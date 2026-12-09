const crypto = require('crypto');
const { getDb } = require('../config/firebaseAdmin');
const { formatINR, rupeesToPaise } = require('../utils/currency');
const { logger } = require('../utils/logger');

function toDateValue(val) {
  if (!val) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val;
  if (typeof val.toDate === 'function') {
    const converted = val.toDate();
    return converted instanceof Date && !Number.isNaN(converted.getTime()) ? converted : null;
  }
  if (typeof val === 'object' && typeof val._seconds === 'number') {
    const ms = val._seconds * 1000 + Math.floor((val._nanoseconds || 0) / 1e6);
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof val === 'object' && typeof val.seconds === 'number') {
    const ms = val.seconds * 1000 + Math.floor((val.nanoseconds || 0) / 1e6);
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

function buildRedemptionDocId(cleanCode, customerId = null, customerEmail = null) {
  const key = customerId
    ? `uid:${String(customerId).trim()}`
    : (customerEmail ? `email:${String(customerEmail).toLowerCase().trim()}` : '');
  if (!key) return null;
  const hash = crypto.createHash('sha256').update(key).digest('hex').slice(0, 24);
  return `${cleanCode}_${hash}`;
}

function resolvePaiseValue(paiseField, legacyField, legacyUnit) {
  if (paiseField !== undefined && paiseField !== null && paiseField !== '') {
    const parsed = Number(paiseField);
    return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 0;
  }
  if (legacyField === undefined || legacyField === null || legacyField === '') {
    return null;
  }
  const numeric = Number(legacyField);
  if (!Number.isFinite(numeric) || numeric < 0) return 0;
  if (legacyUnit === 'rupees') {
    return rupeesToPaise(numeric);
  }
  // Existing documents store fixed amounts and caps directly in paise (e.g. LANE4PRO: 20000)
  return Math.round(numeric);
}

const INITIAL_COUPONS = [
  {
    code: 'WELCOME10',
    description: '10% off on orders above ₹ 999',
    discountType: 'percentage',
    discountValue: 10,
    minOrderValuePaise: 99900,
    maxDiscountPaise: 30000, // ₹ 300 cap
    startDate: new Date('2024-01-01'),
    expiryDate: new Date('2030-12-31'),
    totalUsageLimit: 10000,
    usedCount: 0,
    perCustomerLimit: 1,
    isActive: true
  },
  {
    code: 'LANE4PRO',
    description: 'Flat ₹ 200 off on orders above ₹ 1,499',
    discountType: 'fixed_amount',
    discountValue: 20000, // ₹ 200 in paise
    discountValuePaise: 20000,
    discountUnit: 'paise',
    minOrderValuePaise: 149900,
    startDate: new Date('2024-01-01'),
    expiryDate: new Date('2030-12-31'),
    totalUsageLimit: 5000,
    usedCount: 0,
    perCustomerLimit: 1,
    isActive: true
  }
];

class CouponService {
  async seedInitialCoupons() {
    const db = getDb();
    if (!db) return;

    try {
      const snap = await db.collection('coupons').limit(1).get();
      if (snap.empty) {
        logger.info('Coupons collection empty. Seeding initial promotional coupons...');
        for (const c of INITIAL_COUPONS) {
          await db.collection('coupons').doc(c.code).set({
            ...c,
            createdAt: new Date(),
            updatedAt: new Date()
          });
        }
        logger.info('Successfully seeded WELCOME10 and LANE4PRO coupons.');
      }
    } catch (err) {
      logger.error('Error seeding coupons', err);
    }
  }

  async validateCoupon({ code, subtotalPaise, customerId = null, customerEmail = null }) {
    if (!code || typeof code !== 'string') {
      throw new Error('Please provide a coupon code.');
    }

    const cleanCode = code.toUpperCase().trim();
    const db = getDb();
    const doc = await db.collection('coupons').doc(cleanCode).get();

    if (!doc.exists) {
      throw new Error(`Coupon "${cleanCode}" is invalid.`);
    }

    const coupon = doc.data();

    const hasTotalLimit = coupon.totalUsageLimit !== undefined && coupon.totalUsageLimit !== null;
    const isExhausted = Boolean(hasTotalLimit && (coupon.usedCount || 0) >= coupon.totalUsageLimit);
    if (!coupon.isActive || isExhausted) {
      if (isExhausted && coupon.isActive) {
        try {
          await doc.ref.update({ isActive: false, deactivatedReason: 'redemptions_exhausted', updatedAt: new Date() });
        } catch (_) { }
      }
      throw new Error(`Coupon "${cleanCode}" is no longer active (all redemptions used).`);
    }

    const now = new Date();
    if (coupon.startDate) {
      const startAt = toDateValue(coupon.startDate);
      if (!startAt || startAt > now) {
        throw new Error(`Coupon "${cleanCode}" has not started yet.`);
      }
    }

    if (coupon.expiryDate) {
      const expiresAt = toDateValue(coupon.expiryDate);
      if (!expiresAt || expiresAt < now) {
        throw new Error(`Coupon "${cleanCode}" has expired.`);
      }
    }

    if (coupon.perCustomerLimit && coupon.perCustomerLimit > 0) {
      const redemptionDocId = buildRedemptionDocId(cleanCode, customerId, customerEmail);
      if (redemptionDocId) {
        const redemptionDoc = await db.collection('couponRedemptions').doc(redemptionDocId).get();
        if (redemptionDoc.exists && (redemptionDoc.data().usedCount || 0) >= coupon.perCustomerLimit) {
          throw new Error(`Coupon "${cleanCode}" per-customer usage limit has been reached.`);
        }
      }
    }

    // Min Order Value check (handling both minOrderValuePaise and minOrderValue in rupees)
    const minOrderPaise = coupon.minOrderValuePaise !== undefined && coupon.minOrderValuePaise !== null
      ? Math.max(0, Math.round(Number(coupon.minOrderValuePaise) || 0))
      : (coupon.minOrderValue ? rupeesToPaise(coupon.minOrderValue) : 0);

    if (subtotalPaise < minOrderPaise) {
      const minRequired = formatINR(minOrderPaise);
      throw new Error(`Coupon requires a minimum order value of ${minRequired}.`);
    }

    // Max Order Value check (if coupon specifies an upper ceiling for order eligibility)
    const maxOrderPaise = coupon.maxOrderValuePaise !== undefined && coupon.maxOrderValuePaise !== null
      ? Math.max(0, Math.round(Number(coupon.maxOrderValuePaise) || 0))
      : (coupon.maxOrderValue ? rupeesToPaise(coupon.maxOrderValue) : null);

    if (maxOrderPaise && subtotalPaise > maxOrderPaise) {
      const maxAllowed = formatINR(maxOrderPaise);
      throw new Error(`Coupon is valid only for orders up to ${maxAllowed}.`);
    }

    if (hasTotalLimit && (coupon.usedCount || 0) >= coupon.totalUsageLimit) {
      throw new Error(`Coupon "${cleanCode}" usage limit has been reached.`);
    }

    // Resolve max discount cap in paise without threshold heuristics
    const maxCapPaise = resolvePaiseValue(coupon.maxDiscountPaise, coupon.maxDiscount, coupon.maxDiscountUnit || coupon.discountUnit);

    // Calculate discount in Paise
    let discountPaise = 0;
    if (coupon.discountType === 'percentage') {
      discountPaise = Math.round((subtotalPaise * (Number(coupon.discountValue) || 0)) / 100);
      if (maxCapPaise !== null && maxCapPaise > 0 && discountPaise > maxCapPaise) {
        discountPaise = maxCapPaise;
      }
    } else if (coupon.discountType === 'fixed_amount') {
      const fixedPaise = resolvePaiseValue(coupon.discountValuePaise, coupon.discountValue, coupon.discountUnit) || 0;
      discountPaise = Math.min(fixedPaise, subtotalPaise);
      if (maxCapPaise !== null && maxCapPaise > 0 && discountPaise > maxCapPaise) {
        discountPaise = maxCapPaise;
      }
    }

    // Absolute cap: discount cannot exceed subtotal
    discountPaise = Math.max(0, Math.min(discountPaise, subtotalPaise));

    return {
      isValid: true,
      code: cleanCode,
      description: coupon.description,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      discountPaise,
      discountFormatted: formatINR(discountPaise)
    };
  }

  async recordCouponRedemption(code, customerId = null, customerEmail = null) {
    if (!code) return;
    const cleanCode = code.toUpperCase().trim();
    const db = getDb();
    const docRef = db.collection('coupons').doc(cleanCode);
    const redemptionDocId = buildRedemptionDocId(cleanCode, customerId, customerEmail);
    const redemptionRef = redemptionDocId ? db.collection('couponRedemptions').doc(redemptionDocId) : null;

    await db.runTransaction(async (transaction) => {
      const doc = await transaction.get(docRef);
      const redemptionDoc = redemptionRef ? await transaction.get(redemptionRef) : null;
      if (!doc.exists) return;

      const data = doc.data();
      const current = (data.usedCount || 0) + 1;
      const totalLimit = data.totalUsageLimit;
      const hasTotalLimit = totalLimit !== undefined && totalLimit !== null;
      const isExhausted = Boolean(hasTotalLimit && current >= totalLimit);

      transaction.update(docRef, {
        usedCount: current,
        ...(isExhausted ? { isActive: false, deactivatedReason: 'redemptions_exhausted' } : {}),
        updatedAt: new Date()
      });

      if (redemptionRef) {
        const prevCustomerCount = redemptionDoc && redemptionDoc.exists ? (redemptionDoc.data().usedCount || 0) : 0;
        transaction.set(redemptionRef, {
          couponCode: cleanCode,
          customerId: customerId || null,
          customerEmail: customerEmail ? String(customerEmail).toLowerCase().trim() : null,
          usedCount: prevCustomerCount + 1,
          updatedAt: new Date()
        }, { merge: true });
      }
    });
  }

  async revertCouponRedemption(code, customerId = null, customerEmail = null) {
    if (!code) return;
    const cleanCode = code.toUpperCase().trim();
    const db = getDb();
    const docRef = db.collection('coupons').doc(cleanCode);
    const redemptionDocId = buildRedemptionDocId(cleanCode, customerId, customerEmail);
    const redemptionRef = redemptionDocId ? db.collection('couponRedemptions').doc(redemptionDocId) : null;

    await db.runTransaction(async (transaction) => {
      const doc = await transaction.get(docRef);
      const redemptionDoc = redemptionRef ? await transaction.get(redemptionRef) : null;
      if (!doc.exists) return;

      const data = doc.data();
      const current = Math.max(0, (data.usedCount || 0) - 1);
      const totalLimit = data.totalUsageLimit;
      const hasTotalLimit = totalLimit !== undefined && totalLimit !== null;
      const canReactivate = Boolean(hasTotalLimit && current < totalLimit && data.deactivatedReason === 'redemptions_exhausted');

      transaction.update(docRef, {
        usedCount: current,
        ...(canReactivate ? { isActive: true, deactivatedReason: null } : {}),
        updatedAt: new Date()
      });

      if (redemptionRef && redemptionDoc && redemptionDoc.exists) {
        const nextCustomerCount = Math.max(0, (redemptionDoc.data().usedCount || 0) - 1);
        transaction.update(redemptionRef, {
          usedCount: nextCustomerCount,
          updatedAt: new Date()
        });
      }
    });
  }

  async listCoupons() {
    const db = getDb();
    const snap = await db.collection('coupons').get();
    const results = [];
    for (const d of snap.docs) {
      const data = d.data();
      const totalLimit = data.totalUsageLimit;
      const hasTotalLimit = totalLimit !== undefined && totalLimit !== null;
      const used = data.usedCount || 0;
      let isActive = data.isActive !== false;
      if (hasTotalLimit && used >= totalLimit) {
        isActive = false;
        if (data.isActive !== false) {
          try {
            await d.ref.update({ isActive: false, deactivatedReason: 'redemptions_exhausted', updatedAt: new Date() });
          } catch (_) { }
        }
      }
      results.push({
        code: d.id,
        ...data,
        isActive,
        isExhausted: Boolean(hasTotalLimit && used >= totalLimit),
        minOrderFormatted: formatINR(data.minOrderValuePaise || 0),
        maxDiscountFormatted: data.maxDiscountPaise ? formatINR(data.maxDiscountPaise) : null
      });
    }
    return results;
  }

  async createCoupon(data) {
    const cleanCode = data.code.toUpperCase().trim();
    const db = getDb();
    const docRef = db.collection('coupons').doc(cleanCode);
    const discountType = data.discountType || 'percentage';
    const discountValuePaise = discountType === 'fixed_amount'
      ? (data.discountValuePaise !== undefined && data.discountValuePaise !== null
        ? Math.max(0, Math.round(Number(data.discountValuePaise) || 0))
        : rupeesToPaise(data.discountValue || 0))
      : null;

    const newCoupon = {
      code: cleanCode,
      description: data.description || '',
      discountType,
      discountValue: discountType === 'percentage' ? parseInt(data.discountValue, 10) : discountValuePaise,
      ...(discountType === 'fixed_amount' ? { discountValuePaise, discountUnit: 'paise' } : {}),
      minOrderValuePaise: data.minOrderValuePaise !== undefined ? Math.max(0, Math.round(Number(data.minOrderValuePaise) || 0)) : rupeesToPaise(data.minOrderValue || 0),
      maxDiscountPaise: data.maxDiscountPaise !== undefined && data.maxDiscountPaise !== null
        ? Math.max(0, Math.round(Number(data.maxDiscountPaise) || 0))
        : (data.maxDiscount ? rupeesToPaise(data.maxDiscount) : null),
      ...(data.maxOrderValue !== undefined || data.maxOrderValuePaise !== undefined
        ? {
          maxOrderValuePaise: data.maxOrderValuePaise !== undefined && data.maxOrderValuePaise !== null
            ? Math.max(0, Math.round(Number(data.maxOrderValuePaise) || 0))
            : (data.maxOrderValue ? rupeesToPaise(data.maxOrderValue) : null)
        }
        : {}),
      startDate: data.startDate ? (toDateValue(data.startDate) || new Date()) : new Date(),
      expiryDate: data.expiryDate ? (toDateValue(data.expiryDate) || new Date('2030-12-31')) : new Date('2030-12-31'),
      totalUsageLimit: (data.totalUsageLimit !== undefined && data.totalUsageLimit !== null && data.totalUsageLimit !== '')
        ? Math.max(0, parseInt(data.totalUsageLimit, 10) || 0)
        : null,
      usedCount: 0,
      perCustomerLimit: (data.perCustomerLimit !== undefined && data.perCustomerLimit !== null && data.perCustomerLimit !== '')
        ? Math.max(1, parseInt(data.perCustomerLimit, 10) || 1)
        : 1,
      isActive: data.isActive !== false,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    await docRef.set(newCoupon);
    return newCoupon;
  }

  async updateCoupon(code, data) {
    const cleanCode = code.toUpperCase().trim();
    const db = getDb();
    const docRef = db.collection('coupons').doc(cleanCode);
    const existingDoc = await docRef.get();
    if (!existingDoc.exists) {
      const err = new Error(`Coupon "${cleanCode}" not found.`);
      err.statusCode = 404;
      throw err;
    }

    const existing = existingDoc.data();
    const effectiveType = data.discountType || existing.discountType || 'percentage';
    const updates = {
      ...data,
      updatedAt: new Date()
    };

    if (data.startDate !== undefined) {
      updates.startDate = toDateValue(data.startDate) || new Date();
    }
    if (data.expiryDate !== undefined) {
      updates.expiryDate = toDateValue(data.expiryDate) || new Date('2030-12-31');
    }
    if (data.minOrderValue !== undefined) {
      updates.minOrderValuePaise = rupeesToPaise(data.minOrderValue || 0);
    }
    if (data.maxDiscount !== undefined) {
      updates.maxDiscountPaise = data.maxDiscount ? rupeesToPaise(data.maxDiscount) : null;
    }
    if (data.maxOrderValue !== undefined) {
      updates.maxOrderValuePaise = data.maxOrderValue ? rupeesToPaise(data.maxOrderValue) : null;
    }
    if (effectiveType === 'fixed_amount') {
      if (data.discountValuePaise !== undefined && data.discountValuePaise !== null) {
        const paise = Math.max(0, Math.round(Number(data.discountValuePaise) || 0));
        updates.discountValuePaise = paise;
        updates.discountValue = paise;
        updates.discountUnit = 'paise';
      } else if (data.discountValue !== undefined) {
        const paise = rupeesToPaise(data.discountValue);
        updates.discountValuePaise = paise;
        updates.discountValue = paise;
        updates.discountUnit = 'paise';
      }
    } else if (data.discountValue !== undefined) {
      updates.discountValue = parseInt(data.discountValue, 10);
      updates.discountValuePaise = null;
    }

    await docRef.update(updates);
    const updated = await docRef.get();
    return updated.data();
  }

  async deleteCoupon(code) {
    const cleanCode = code.toUpperCase().trim();
    const db = getDb();
    await db.collection('coupons').doc(cleanCode).delete();
    return { code: cleanCode, deleted: true };
  }

  async getCouponByCode(code) {
    if (!code) return null;
    const cleanCode = code.toUpperCase().trim();
    const db = getDb();
    if (!db) return null;
    const doc = await db.collection('coupons').doc(cleanCode).get();
    if (doc.exists) {
      const data = doc.data();
      return { id: doc.id, ...data, usedCount: data.usedCount || 0, currentUses: data.usedCount || 0 };
    }
    const snap = await db.collection('coupons').where('code', '==', cleanCode).limit(1).get();
    if (!snap.empty) {
      const data = snap.docs[0].data();
      return { id: snap.docs[0].id, ...data, usedCount: data.usedCount || 0, currentUses: data.usedCount || 0 };
    }
    return null;
  }
}

const instance = new CouponService();
instance.buildRedemptionDocId = buildRedemptionDocId;
module.exports = instance;

