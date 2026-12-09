const { getDb } = require('../config/firebaseAdmin');
const { staffNotificationService } = require('./staffNotificationService');
const { ADMIN_ROLES, ROLE_PERMISSIONS } = require('../constants/roles');

class ReturnService {
  async submitReturn({ orderId, items, reason, comments = '', upiIdForRefund, orderAccessToken = '' }, customer = null) {
    const db = getDb();
    if (!orderId || !reason || !upiIdForRefund) {
      throw new Error('Order ID, return reason, and UPI ID for refund are required.');
    }

    let orderDoc = await db.collection('orders').doc(orderId).get();
    let orderData = orderDoc.exists ? orderDoc.data() : null;
    let actualOrderId = orderId;
    if (!orderData) {
      const snap = await db.collection('orders').where('orderNumber', '==', orderId).limit(1).get();
      if (!snap.empty) {
        orderDoc = snap.docs[0];
        orderData = orderDoc.data();
        actualOrderId = orderDoc.id;
      }
    }
    if (!orderData) throw new Error('Order not found');

    if (!customer && !orderAccessToken) {
      const err = new Error('Authentication required to submit a return request.');
      err.statusCode = 401;
      throw err;
    }

    const isAdmin = customer && customer.role && ADMIN_ROLES.includes(customer.role);

    if (!isAdmin) {
      const { verifyOrderAccessToken } = require('../utils/orderSecurity');
      const tokenValid = verifyOrderAccessToken(actualOrderId, orderData.customerEmail, orderAccessToken);

      if (!tokenValid) {
        // 1. Registered Customer Orders: strictly enforce customer.uid match
        if (orderData.customerId) {
          if (!customer || !customer.uid || customer.uid !== orderData.customerId) {
            const err = new Error('Unauthorized return request: You can only request returns for your own registered orders.');
            err.statusCode = 403;
            throw err;
          }
        } else {
          // 2. Guest Orders: require verified email or cryptographic orderAccessToken
          const verifiedEmailMatches = Boolean(
            customer &&
            customer.email &&
            customer.emailVerified === true &&
            orderData.customerEmail &&
            customer.email.toLowerCase().trim() === orderData.customerEmail.toLowerCase().trim()
          );

          if (!verifiedEmailMatches) {
            const err = new Error('Unauthorized return request: For guest orders, a verified email account or valid order verification token is required.');
            err.statusCode = 403;
            throw err;
          }
        }
      }
    }

    const orderDocRef = db.collection('orders').doc(actualOrderId);
    const docRef = db.collection('returns').doc();
    const returnId = `L4-RET-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = new Date();
    let returnRecord;

    // Atomic eligibility validation & return creation transaction
    await db.runTransaction(async (transaction) => {
      const freshOrderDoc = await transaction.get(orderDocRef);
      if (!freshOrderDoc.exists) throw new Error('Order not found');
      const freshOrderData = freshOrderDoc.data();

      // Guard against duplicate active return requests
      if (
        freshOrderData.returnRequested === true ||
        freshOrderData.returnStatus === 'requested' ||
        freshOrderData.returnStatus === 'approved' ||
        freshOrderData.status === 'returned' ||
        freshOrderData.status === 'refunded'
      ) {
        const err = new Error(`A return request has already been submitted for order #${freshOrderData.orderNumber || actualOrderId}.`);
        err.statusCode = 400;
        err.code = 'RETURN_ALREADY_REQUESTED';
        throw err;
      }

      // Guard against returning orders outside eligible post-delivery & paid statuses
      const currentStatus = freshOrderData.status || freshOrderData.orderStatus;
      if (currentStatus === 'cancelled') {
        const err = new Error('Cannot request a return for order in "cancelled" status.');
        err.statusCode = 400;
        err.code = 'INVALID_RETURN_ORDER_STATUS';
        throw err;
      }
      if (currentStatus !== 'delivered') {
        const err = new Error(`Returns can only be requested for delivered orders (current status: "${currentStatus || 'unknown'}").`);
        err.statusCode = 400;
        err.code = 'INVALID_RETURN_ORDER_STATUS';
        throw err;
      }

      const paidStatuses = ['verified', 'paid', 'captured'];
      if (!freshOrderData.paymentStatus || !paidStatuses.includes(freshOrderData.paymentStatus)) {
        const err = new Error('Returns can only be requested for orders with verified payment.');
        err.statusCode = 400;
        err.code = 'UNPAID_RETURN_ORDER';
        throw err;
      }

      const originalItems = Array.isArray(freshOrderData.items) ? freshOrderData.items : [];
      if (originalItems.length === 0) {
        const err = new Error('Order contains no returnable items.');
        err.statusCode = 400;
        err.code = 'INVALID_RETURN_ITEMS';
        throw err;
      }

      // Build server-authoritative item lookup & maximum returnable quantity map
      const orderItemEntries = originalItems.map((orig, idx) => ({
        key: orig.sku ? `sku:${String(orig.sku).trim()}` : `idx:${idx}`,
        orig,
        orderedQty: Math.max(1, parseInt(orig.quantity, 10) || 1)
      }));

      const maxQtyByKey = new Map();
      const templateByKey = new Map();
      for (const entry of orderItemEntries) {
        maxQtyByKey.set(entry.key, (maxQtyByKey.get(entry.key) || 0) + entry.orderedQty);
        if (!templateByKey.has(entry.key)) {
          templateByKey.set(entry.key, entry.orig);
        }
      }

      let validatedReturnItems = [];
      if (items === undefined || items === null) {
        for (const [key, orig] of templateByKey.entries()) {
          validatedReturnItems.push({
            ...orig,
            quantity: maxQtyByKey.get(key)
          });
        }
      } else {
        if (!Array.isArray(items) || items.length === 0) {
          const err = new Error('Return items must be a non-empty list when specified.');
          err.statusCode = 400;
          err.code = 'INVALID_RETURN_ITEMS';
          throw err;
        }

        const requestedQtyByKey = new Map();
        for (const reqItem of items) {
          if (!reqItem || typeof reqItem !== 'object') {
            const err = new Error('Invalid return item entry.');
            err.statusCode = 400;
            err.code = 'INVALID_RETURN_ITEMS';
            throw err;
          }

          const reqSku = reqItem.sku ? String(reqItem.sku).trim() : '';
          const reqProdId = reqItem.productId ? String(reqItem.productId).trim() : '';
          const reqVarId = reqItem.variantId ? String(reqItem.variantId).trim() : '';

          const matchedEntry = orderItemEntries.find((entry) => {
            const orig = entry.orig;
            if (reqSku && orig.sku && String(orig.sku).trim() === reqSku) return true;
            if (!reqSku && reqProdId && orig.productId === reqProdId) {
              return !reqVarId || orig.variantId === reqVarId;
            }
            return false;
          });

          if (!matchedEntry) {
            const err = new Error(`Requested return item (${reqSku || reqProdId || 'unknown'}) does not belong to order #${freshOrderData.orderNumber || actualOrderId}.`);
            err.statusCode = 400;
            err.code = 'INVALID_RETURN_ITEMS';
            throw err;
          }

          const reqQty = Number(reqItem.quantity);
          if (!Number.isInteger(reqQty) || reqQty < 1) {
            const err = new Error(`Invalid return quantity for item ${matchedEntry.orig.sku || matchedEntry.orig.name || 'item'}. Must be an integer >= 1.`);
            err.statusCode = 400;
            err.code = 'INVALID_RETURN_QUANTITY';
            throw err;
          }

          const cumulative = (requestedQtyByKey.get(matchedEntry.key) || 0) + reqQty;
          const maxAllowed = maxQtyByKey.get(matchedEntry.key) || 0;
          if (cumulative > maxAllowed) {
            const err = new Error(`Requested return quantity (${cumulative}) exceeds ordered quantity (${maxAllowed}) for ${matchedEntry.orig.sku || matchedEntry.orig.productId}.`);
            err.statusCode = 400;
            err.code = 'INVALID_RETURN_QUANTITY';
            throw err;
          }

          requestedQtyByKey.set(matchedEntry.key, cumulative);
        }

        for (const [key, qty] of requestedQtyByKey.entries()) {
          const orig = templateByKey.get(key);
          validatedReturnItems.push({
            ...orig,
            quantity: qty
          });
        }
      }

      returnRecord = {
        returnId,
        docId: docRef.id,
        orderId: actualOrderId,
        orderNumber: freshOrderData.orderNumber || orderId,
        customerId: customer ? customer.uid : (freshOrderData.customerId || null),
        customerEmail: freshOrderData.customerEmail,
        items: validatedReturnItems,
        reason: reason.trim(),
        comments: typeof comments === 'string' ? comments.trim().slice(0, 2000) : '',
        customerUpiId: upiIdForRefund.trim(),
        status: 'requested',
        createdAt: now,
        updatedAt: now
      };

      transaction.set(docRef, returnRecord);
      transaction.update(orderDocRef, {
        returnRequested: true,
        returnId,
        returnStatus: 'requested',
        updatedAt: now
      });
    });

    await db.collection('notifications').add({
      type: 'return_requested',
      title: 'New Return Request',
      message: `Return request ${returnId} for order ${orderData.orderNumber || orderId}`,
      referenceId: returnId,
      isRead: false,
      createdAt: now
    });

    // Notify staff of return request (non-blocking async)
    staffNotificationService.notifyReturnRequested({
      returnId: returnRecord.returnId,
      orderId: returnRecord.orderId,
      orderNumber: returnRecord.orderNumber,
      customerEmail: returnRecord.customerEmail,
      reason: returnRecord.reason,
      items: returnRecord.items
    });

    return returnRecord;
  }

  async getMyReturns(customerId) {
    const db = getDb();
    const snap = await db.collection('returns').where('customerId', '==', customerId).get();
    return snap.docs.map(d => d.data());
  }

  async listAdminReturns(filters = {}) {
    const db = getDb();
    let query = db.collection('returns');
    if (filters.status) query = query.where('status', '==', filters.status);

    const snap = await query.get();
    const list = snap.docs.map(d => ({ docId: d.id, ...d.data() }));
    list.sort((a, b) => {
      const ta = a.createdAt ? (a.createdAt.toMillis ? a.createdAt.toMillis() : new Date(a.createdAt).getTime()) : 0;
      const tb = b.createdAt ? (b.createdAt.toMillis ? b.createdAt.toMillis() : new Date(b.createdAt).getTime()) : 0;
      return tb - ta;
    });
    return list;
  }

  async updateReturnStatus(docId, { status, adminNotes, refundReference, restock = true, itemsReceived = false, inspectionStatus = null }, adminUser) {
    if (status === 'refunded') {
      const callerRole = (adminUser && adminUser.role) || 'order_manager';
      const callerPerms = Array.isArray(adminUser && adminUser.permissions) && adminUser.permissions.length
        ? adminUser.permissions
        : (ROLE_PERMISSIONS[callerRole] || []);
      const canIssueRefund = callerPerms.includes('orders:refund') || ['admin', 'super_admin'].includes(callerRole);
      if (!canIssueRefund) {
        const err = new Error('Access denied: Only Administrators with refund permission can issue return refunds.');
        err.statusCode = 403;
        err.code = 'INSUFFICIENT_PERMISSIONS';
        throw err;
      }
    }

    const db = getDb();
    const docRef = db.collection('returns').doc(docId);
    const returnSnap = await docRef.get();
    if (!returnSnap.exists) {
      throw new Error('Return request not found');
    }
    const returnData = returnSnap.data();
    const now = new Date();
    const adminIdentity = (adminUser && (adminUser.email || adminUser.uid)) || 'system';

    const updates = {
      status,
      adminNotes: adminNotes || returnData.adminNotes || '',
      updatedAt: now
    };

    if (refundReference) {
      updates.refundReference = refundReference;
    }

    // Persist explicit restock restriction if admin disallows restocking
    if (restock === false) {
      updates.restockRestricted = true;
    }

    // Record lifecycle milestone timestamps & staff identities
    if (status === 'authorized' || status === 'approved') {
      updates.authorizedAt = returnData.authorizedAt || now;
      updates.authorizedBy = returnData.authorizedBy || adminIdentity;
    }

    if (status === 'received' || itemsReceived === true) {
      updates.itemsReceived = true;
      updates.receivedAt = returnData.receivedAt || now;
      updates.receivedBy = returnData.receivedBy || adminIdentity;
    }

    if (status === 'accepted' || inspectionStatus === 'passed') {
      updates.itemsReceived = true;
      updates.receivedAt = returnData.receivedAt || now;
      updates.receivedBy = returnData.receivedBy || adminIdentity;
      updates.inspectionStatus = 'passed';
      updates.inspectedAt = returnData.inspectedAt || now;
      updates.inspectedBy = returnData.inspectedBy || adminIdentity;
    } else if (status === 'rejected' || inspectionStatus === 'failed') {
      updates.inspectionStatus = 'failed';
      updates.inspectedAt = returnData.inspectedAt || now;
      updates.inspectedBy = returnData.inspectedBy || adminIdentity;
    }

    // Resolve associated order in orders collection
    const orderId = returnData.orderId;
    let orderDoc = null;
    let orderRef = null;
    let orderData = null;

    if (orderId) {
      try {
        orderRef = db.collection('orders').doc(orderId);
        let snap = await orderRef.get();
        if (!snap.exists && returnData.orderNumber) {
          const numSnap = await db.collection('orders').where('orderNumber', '==', returnData.orderNumber).limit(1).get();
          if (!numSnap.empty) {
            snap = numSnap.docs[0];
            orderRef = snap.ref;
          }
        }
        if (snap.exists) {
          orderDoc = snap;
          orderData = snap.data();
        }
      } catch (err) {
        console.error('Error fetching associated order for return:', err);
      }
    }

    // Restocking eligibility rules:
    // 1. Authorization alone (status === 'authorized' or 'requested') NEVER restores stock.
    // 2. Physical receipt alone (status === 'received') NEVER restores stock.
    // 3. Rejection (status === 'rejected') NEVER restores stock.
    // 4. Restocking occurs ONLY upon explicit acceptance ('accepted' or 'approved' with inspection passed)
    //    and NEVER if restockRestricted is true.
    // 5. Refund completion ('refunded') does NOT independently trigger restocking.
    const isRestockRestricted = updates.restockRestricted === true || returnData.restockRestricted === true || restock === false;
    const isAccepted = status === 'accepted' || (status === 'approved' && !isRestockRestricted);
    const hasPhysicalReceipt = updates.itemsReceived === true || returnData.itemsReceived === true || isAccepted;
    const hasInspectionPassed = updates.inspectionStatus === 'passed' || returnData.inspectionStatus === 'passed' || isAccepted;

    const shouldRestock = isAccepted && hasPhysicalReceipt && hasInspectionPassed && !isRestockRestricted;
    let restockedEntries = [];

    const itemsToRestock = (Array.isArray(returnData.items) && returnData.items.length > 0)
      ? returnData.items
      : (orderData && Array.isArray(orderData.items) ? orderData.items : []);

    await db.runTransaction(async (transaction) => {
      const freshReturnDoc = await transaction.get(docRef);
      if (!freshReturnDoc.exists) throw new Error('Return request not found');
      const freshReturnData = freshReturnDoc.data();

      let freshOrderDoc = null;
      let freshOrderData = orderData;
      if (orderRef) {
        freshOrderDoc = await transaction.get(orderRef);
        if (freshOrderDoc.exists) {
          freshOrderData = freshOrderDoc.data();
        }
      }

      const alreadyRestockedTx = freshReturnData.stockRestored === true ||
        (freshOrderData && (freshOrderData.returnStockRestored === true || freshOrderData.stockRestored === true));

      const txInvRestocks = [];
      if (shouldRestock && !alreadyRestockedTx) {
        const sourceItems = (Array.isArray(freshReturnData.items) && freshReturnData.items.length > 0)
          ? freshReturnData.items
          : (freshOrderData && Array.isArray(freshOrderData.items) ? freshOrderData.items : itemsToRestock);

        const qtyBySku = new Map();
        const sampleBySku = new Map();
        for (const item of sourceItems) {
          const sku = item && item.sku;
          let qty = parseInt(item && item.quantity, 10);
          if (!sku || !Number.isInteger(qty) || qty <= 0) continue;
          qtyBySku.set(sku, (qtyBySku.get(sku) || 0) + qty);
          if (!sampleBySku.has(sku)) sampleBySku.set(sku, item);
        }

        for (const [sku, totalQty] of qtyBySku.entries()) {
          let qty = totalQty;
          if (freshOrderData && Array.isArray(freshOrderData.items)) {
            const orderedForSku = freshOrderData.items
              .filter(o => o.sku === sku)
              .reduce((sum, o) => sum + (parseInt(o.quantity, 10) || 1), 0);
            if (orderedForSku > 0) {
              qty = Math.min(qty, orderedForSku);
            }
          }
          const invRef = db.collection('inventory').doc(sku);
          const invDoc = await transaction.get(invRef);
          const item = sampleBySku.get(sku);
          txInvRestocks.push({
            sku,
            qty,
            item,
            invRef,
            invExists: invDoc.exists,
            inv: invDoc.exists ? invDoc.data() : null
          });
        }

        for (const entry of txInvRestocks) {
          if (entry.invExists) {
            const currentAvailable = typeof entry.inv.availableQuantity === 'number' ? entry.inv.availableQuantity : 0;
            const newAvailable = currentAvailable + entry.qty;
            transaction.update(entry.invRef, {
              availableQuantity: newAvailable,
              isOutOfStock: newAvailable <= 0,
              updatedAt: now
            });
            entry.prevAvailable = currentAvailable;
            entry.newAvailable = newAvailable;
          }
        }

        updates.stockRestored = true;
        updates.stockRestoredAt = now;
        restockedEntries = txInvRestocks;
      }

      transaction.update(docRef, updates);

      if (orderRef && freshOrderDoc && freshOrderDoc.exists) {
        orderData = freshOrderData;
        const orderUpdates = { updatedAt: now };

        if (updates.stockRestored) {
          orderUpdates.returnStockRestored = true;
          orderUpdates.returnStockRestoredAt = now;
        }

        const computeRefundAmountPaise = () => {
          const fullPayable = (freshOrderData.pricing && freshOrderData.pricing.finalPayablePaise) || 0;
          const origItems = Array.isArray(freshOrderData.items) ? freshOrderData.items : [];
          const retItems = Array.isArray(freshReturnData.items) ? freshReturnData.items : [];
          if (!origItems.length || !retItems.length) return fullPayable;

          const itemLineTotal = (it) => {
            const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
            if (typeof it.totalPricePaise === 'number' && it.quantity) {
              return Math.round((it.totalPricePaise / Math.max(1, parseInt(it.quantity, 10) || 1)) * qty);
            }
            const unit = typeof it.unitPricePaise === 'number'
              ? it.unitPricePaise
              : (typeof it.pricePaise === 'number' ? it.pricePaise : 0);
            return unit * qty;
          };

          const totalOrigUnits = origItems.reduce((sum, it) => sum + Math.max(1, parseInt(it.quantity, 10) || 1), 0);
          const totalRetUnits = retItems.reduce((sum, it) => sum + Math.max(1, parseInt(it.quantity, 10) || 1), 0);
          if (totalRetUnits >= totalOrigUnits) {
            return fullPayable;
          }

          const origRawTotal = origItems.reduce((sum, it) => sum + itemLineTotal(it), 0);
          const retRawTotal = retItems.reduce((sum, it) => sum + itemLineTotal(it), 0);
          const couponDisc = (freshOrderData.pricing && freshOrderData.pricing.couponDiscountPaise) || 0;
          const itemsNetPayable = Math.max(0, origRawTotal - couponDisc);
          if (origRawTotal <= 0) return fullPayable;
          return Math.min(fullPayable, Math.round((retRawTotal / origRawTotal) * itemsNetPayable));
        };

        if (status === 'authorized') {
          orderUpdates.returnStatus = 'authorized';
        } else if (status === 'received') {
          orderUpdates.returnStatus = 'received';
          orderUpdates.financialStatus = 'returned_inspection_pending';
        } else if (status === 'accepted' || status === 'approved') {
          const calcRefundPaise = computeRefundAmountPaise();
          orderUpdates.status = 'returned';
          orderUpdates.orderStatus = 'returned';
          orderUpdates.returnStatus = status;
          orderUpdates.refundStatus = 'pending_refund';
          orderUpdates.financialStatus = 'returned_refund_pending';
          orderUpdates.refundDetails = {
            refundId: freshReturnData.returnId,
            originalAmountPaise: (freshOrderData.pricing && freshOrderData.pricing.finalPayablePaise) || 0,
            refundAmountPaise: calcRefundPaise,
            status: 'pending_refund',
            initiatedAt: now,
            initiatedBy: adminIdentity,
            customerUpiId: freshReturnData.customerUpiId || '',
            reason: freshReturnData.reason || 'Return approved'
          };
        } else if (status === 'refunded') {
          const calcRefundPaise = (freshOrderData.refundDetails && typeof freshOrderData.refundDetails.refundAmountPaise === 'number')
            ? freshOrderData.refundDetails.refundAmountPaise
            : computeRefundAmountPaise();
          orderUpdates.status = 'refunded';
          orderUpdates.orderStatus = 'refunded';
          orderUpdates.returnStatus = 'refunded';
          orderUpdates.refundStatus = 'refunded';
          orderUpdates.financialStatus = 'refunded';
          orderUpdates.refundDetails = {
            ...(freshOrderData.refundDetails || {}),
            refundId: freshReturnData.returnId,
            refundReference: refundReference || adminNotes || 'UPI-REFUND',
            refundMethod: 'UPI',
            upiId: freshReturnData.customerUpiId || '',
            amountPaise: calcRefundPaise,
            refundAmountPaise: calcRefundPaise,
            status: 'refunded',
            completedAt: now,
            completedBy: adminIdentity,
            notes: adminNotes || 'Refund processed to customer UPI'
          };
        } else if (status === 'rejected') {
          orderUpdates.returnStatus = 'rejected';
          orderUpdates.returnRequested = false;
        }

        transaction.update(orderRef, orderUpdates);
      }
    });

    // Post-transaction ledger & catalog physical stock sync (exactly once per atomic restock)
    for (const entry of restockedEntries) {
      const { sku, qty, item, invRef, invExists, inv, prevAvailable, newAvailable } = entry;
      try {
        if (invExists) {
          await invRef.collection('ledger').add({
            type: 'return_restock',
            quantityChanged: qty,
            previousQuantity: prevAvailable,
            newBalance: newAvailable,
            reservedQuantity: inv.reservedQuantity || 0,
            returnId: returnData.returnId || docId,
            orderId: returnData.orderId || (orderDoc && orderDoc.id) || '',
            orderNumber: returnData.orderNumber || (orderData && orderData.orderNumber) || '',
            reason: 'Return approved and restocked',
            adjustedByUid: adminIdentity,
            timestamp: now
          });
        }

        let pDoc = null;
        if (item.productId) {
          const pSnap = await db.collection('products').doc(item.productId).get();
          if (pSnap.exists) pDoc = pSnap;
        }
        if (!pDoc && item.slug) {
          const pSnap = await db.collection('products').where('slug', '==', item.slug).limit(1).get();
          if (!pSnap.empty) pDoc = pSnap.docs[0];
        }
        if (!pDoc) {
          const allProductsSnap = await db.collection('products').get();
          for (const d of allProductsSnap.docs) {
            const pd = d.data();
            if (pd.sku === sku || (Array.isArray(pd.variants) && pd.variants.some(v => v.sku === sku))) {
              pDoc = d;
              break;
            }
          }
        }

        if (pDoc) {
          const pData = pDoc.data();
          let matched = false;
          let updatedVariants = [];
          if (Array.isArray(pData.variants) && pData.variants.length > 0) {
            updatedVariants = pData.variants.map(v => {
              if (v.sku === sku || (item.variantId && v.variantId === item.variantId)) {
                matched = true;
                const currentVStock = typeof v.stockQuantity === 'number'
                  ? v.stockQuantity
                  : ((inv && inv.availableQuantity) || 0);
                return { ...v, stockQuantity: currentVStock + qty };
              }
              return v;
            });
          }

          const newTotalStock = matched
            ? updatedVariants.reduce((sum, v) => sum + (v.stockQuantity || 0), 0)
            : ((typeof pData.stockQuantity === 'number' ? pData.stockQuantity : 0) + qty);

          const pUpdates = {
            stockQuantity: newTotalStock,
            updatedAt: now
          };
          if (matched) {
            pUpdates.variants = updatedVariants;
          } else if (Array.isArray(pData.variants) && pData.variants.length > 0) {
            pUpdates.variants = pData.variants.map((v, i) => i === 0 ? { ...v, stockQuantity: newTotalStock } : v);
          }
          const targetProductRef = pDoc.ref || db.collection('products').doc(pDoc.id);
          await targetProductRef.update(pUpdates);
        }
      } catch (restockErr) {
        console.error(`Error syncing product stock for SKU ${sku} on return approval:`, restockErr);
      }
    }

    // Customer / Admin Notifications
    try {
      if (status === 'approved') {
        await db.collection('notifications').add({
          type: 'return_approved',
          title: 'Return Request Approved',
          message: `Return request ${returnData.returnId || docId} for order ${returnData.orderNumber || orderId} has been approved.`,
          referenceId: returnData.returnId || docId,
          isRead: false,
          createdAt: now
        });
      } else if (status === 'rejected') {
        await db.collection('notifications').add({
          type: 'return_rejected',
          title: 'Return Request Rejected',
          message: `Return request ${returnData.returnId || docId} for order ${returnData.orderNumber || orderId} was rejected. Reason: ${adminNotes || 'Does not meet return criteria.'}`,
          referenceId: returnData.returnId || docId,
          isRead: false,
          createdAt: now
        });
      }
    } catch (_) { }

    // Admin Activity Log
    if (adminUser) {
      try {
        await db.collection('adminActivityLogs').add({
          adminUid: adminUser.uid,
          adminEmail: adminUser.email,
          action: 'return_status_updated',
          resourceType: 'returns',
          resourceId: docId,
          details: {
            returnId: returnData.returnId,
            orderId,
            previousStatus: returnData.status,
            newStatus: status,
            stockRestored: updates.stockRestored || false,
            adminNotes,
            refundReference
          },
          timestamp: now
        });
      } catch (_) { }
    }

    return { docId, ...updates, orderId };
  }
}

module.exports = new ReturnService();

