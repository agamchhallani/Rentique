(function (root) {
    'use strict';

    const pad = (n) => String(n).padStart(2, '0');

    function toDateInputValue(d) {
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }

    function parseLocalDate(val) {
        if (val instanceof Date) {
            const c = new Date(val);
            c.setHours(0, 0, 0, 0);
            return c;
        }
        const str = String(val || '').trim();
        const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (match) {
            return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
        }
        const fallback = new Date(str || Date.now());
        fallback.setHours(0, 0, 0, 0);
        return fallback;
    }

    function getDaysBetween(sDateStr, eDateStr) {
        const s = parseLocalDate(sDateStr);
        const e = parseLocalDate(eDateStr);
        const diff = Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1;
        return diff >= 1 ? diff : 1;
    }

    function getReservedStatus(targetDate, opts) {
        const d = new Date(targetDate);
        d.setHours(0, 0, 0, 0);
        const day = d.getDate();
        const m = d.getMonth();
        const y = d.getFullYear();

        const calMonth = opts && opts.calMonth !== undefined ? opts.calMonth : m;
        const calYear = opts && opts.calYear !== undefined ? opts.calYear : y;
        const productId = opts && opts.productId;

        const isOct2026 = (y === 2026 && m === 9);
        const isCurrentMonthDemo = (m === calMonth && y === calYear);

        if ((isOct2026 || isCurrentMonthDemo) && (day === 12 || day === 13)) {
            return { isBlocked: true, type: 'reserved', label: 'Booked by active buyer reservation' };
        }
        if ((isOct2026 || isCurrentMonthDemo) && day === 14) {
            return { isBlocked: true, type: 'buffer', label: 'Mandatory 4-hour turnaround & sanitization buffer' };
        }

        if (root.RentFlowCatalog && Array.isArray(root.RentFlowCatalog.orders)) {
            for (const ord of root.RentFlowCatalog.orders) {
                if (ord.productId === productId || (ord.items && ord.items.some(i => i.productId === productId))) {
                    const oStart = new Date(ord.startDate);
                    const oEnd = new Date(ord.bufferEndDate || ord.endDate);
                    oStart.setHours(0, 0, 0, 0);
                    oEnd.setHours(23, 59, 59, 999);
                    if (d >= oStart && d <= oEnd) {
                        return { isBlocked: true, type: 'reserved', label: 'Reserved by Order #' + (ord.id || ord._id) };
                    }
                }
            }
        }

        return { isBlocked: false };
    }

    function isRangeOverlappingReserved(startDate, endDate, opts) {
        const s = new Date(startDate);
        const e = new Date(endDate);
        s.setHours(0, 0, 0, 0);
        e.setHours(0, 0, 0, 0);

        const cur = new Date(s);
        while (cur <= e) {
            const status = getReservedStatus(cur, opts);
            if (status.isBlocked) {
                return {
                    overlap: true,
                    blockedDate: new Date(cur),
                    type: status.type,
                    label: status.label
                };
            }
            cur.setDate(cur.getDate() + 1);
        }
        return { overlap: false };
    }

    function getNextAvailableDate(fromDate, opts) {
        const cur = new Date(fromDate);
        cur.setHours(0, 0, 0, 0);
        while (getReservedStatus(cur, opts).isBlocked) {
            cur.setDate(cur.getDate() + 1);
        }
        return cur;
    }

    root.RentiqueProductDates = {
        toDateInputValue: toDateInputValue,
        parseLocalDate: parseLocalDate,
        getDaysBetween: getDaysBetween,
        getReservedStatus: getReservedStatus,
        isRangeOverlappingReserved: isRangeOverlappingReserved,
        getNextAvailableDate: getNextAvailableDate
    };
}(typeof self !== 'undefined' ? self : this));
