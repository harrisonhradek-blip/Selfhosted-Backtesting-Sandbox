export function normalizeRect(a, b) {
    return { left: Math.min(a.logical, b.logical), right: Math.max(a.logical, b.logical),
        top: Math.max(a.price, b.price), bottom: Math.min(a.price, b.price) };
}

export function shiftPriceByScale(price, delta, logarithmic = false) {
    return logarithmic && price > 0 ? price * Math.exp(delta) : price + delta;
}

export function clipRayToRect(a, b, rect) {
    return clipParametric(a, { x: b.x - a.x, y: b.y - a.y }, rect, 0, Infinity);
}

export function clipLineToRect(a, b, rect) {
    return clipParametric(a, { x: b.x - a.x, y: b.y - a.y }, rect, -Infinity, Infinity);
}

function clipParametric(a, d, rect, low, high) {
    if (Math.hypot(d.x, d.y) < 1e-9) return null;
    const edges = [[-d.x, a.x - rect.left], [d.x, rect.right - a.x],
        [-d.y, a.y - rect.top], [d.y, rect.bottom - a.y]];
    for (const [p, q] of edges) {
        if (Math.abs(p) < 1e-12) { if (q < 0) return null; continue; }
        const t = q / p;
        if (p < 0) low = Math.max(low, t); else high = Math.min(high, t);
        if (low > high) return null;
    }
    return [{ x: a.x + low * d.x, y: a.y + low * d.y },
        { x: a.x + high * d.x, y: a.y + high * d.y }];
}

export function distancePointToSegment(p, a, b) {
    return distanceToParametric(p, a, b, 0, 1);
}

export function distancePointToRay(p, a, b) {
    return distanceToParametric(p, a, b, 0, Infinity);
}

function distanceToParametric(p, a, b, min, max) {
    const dx = b.x - a.x, dy = b.y - a.y, n = dx * dx + dy * dy;
    if (!n) return Math.hypot(p.x - a.x, p.y - a.y);
    const t = Math.max(min, Math.min(max, ((p.x-a.x)*dx + (p.y-a.y)*dy)/n));
    return Math.hypot(p.x-a.x-t*dx, p.y-a.y-t*dy);
}

export function hitTestRect(p, rect, tolerance = 6) {
    const inside = p.x >= rect.left && p.x <= rect.right && p.y >= rect.top && p.y <= rect.bottom;
    const near = p.x >= rect.left-tolerance && p.x <= rect.right+tolerance &&
        p.y >= rect.top-tolerance && p.y <= rect.bottom+tolerance;
    return inside || (near && (Math.abs(p.x-rect.left)<=tolerance ||
        Math.abs(p.x-rect.right)<=tolerance || Math.abs(p.y-rect.top)<=tolerance ||
        Math.abs(p.y-rect.bottom)<=tolerance));
}

export function hitTestHandle(p, handles, radius = 10) {
    for (const handle of handles) {
        if (Math.hypot(p.x-handle.x, p.y-handle.y) <= radius) return handle.id;
    }
    return null;
}

export function hitTestPriority(point, candidates, radius = 10) {
    for (let i=candidates.length-1;i>=0;i--) {
        const candidate=candidates[i];
        const handle=hitTestHandle(point,candidate.handles||[],radius);
        if(handle)return {drawing:candidate.drawing,part:'handle',handle,cursor:candidate.cursors?.[handle]||'pointer'};
    }
    for (let i=candidates.length-1;i>=0;i--) {
        if(candidates[i].bodyHit)return {drawing:candidates[i].drawing,part:'body',cursor:'move'};
    }
    return null;
}

export function resolveAnchor(anchor, candles, logicalToCoordinate, priceToCoordinate) {
    if (!candles.length) return null;
    const index = nearestCandleIndex(candles, anchor.time);
    return { x: logicalToCoordinate(index + anchor.offset), y: priceToCoordinate(anchor.price) };
}

export function anchorFromPixel(x, y, candles, coordinateToLogical, coordinateToPrice) {
    const logical = coordinateToLogical(x);
    if (!Number.isFinite(logical) || !candles.length) return null;
    return anchorFromLogicalPrice(logical, coordinateToPrice(y), candles);
}

export function anchorFromLogicalPrice(logical, price, candles) {
    if (!candles.length || !Number.isFinite(logical) || !Number.isFinite(price)) return null;
    const index = Math.max(0, Math.min(candles.length - 1, Math.round(logical)));
    return { time: candles[index].time, offset: logical-index, price };
}

export function nearestCandleIndex(candles, time) {
    if (!candles.length) return -1;
    let low = 0, high = candles.length;
    while (low < high) {
        const middle = (low + high) >> 1;
        if (candles[middle].time < time) low = middle + 1; else high = middle;
    }
    if (low === 0) return 0;
    if (low === candles.length) return low - 1;
    return time-candles[low-1].time <= candles[low].time-time ? low-1 : low;
}

export function snapToBar(anchor, candles, logical) {
    if (!candles.length || !Number.isFinite(logical)) return anchor;
    return anchorFromLogicalPrice(Math.round(logical), anchor.price, candles);
}

export function snapToOHLC(anchor, candles, logical, y, priceToCoordinate, threshold = 10, visibleCount = candles.length) {
    const snapped = snapToBar(anchor, candles, logical);
    const index=nearestCandleIndex(candles,snapped.time);
    if(index>=visibleCount)return snapped;
    const candle = candles[index];
    let price = null, distance = threshold;
    for (const candidate of [candle.open, candle.high, candle.low, candle.close]) {
        const next = Math.abs(priceToCoordinate(candidate)-y);
        if (next <= distance) { distance=next; price=candidate; }
    }
    return price === null ? snapped : { ...snapped, price };
}

export function medianInterval(candles, fallback = 60) {
    if (candles.length < 2) return fallback;
    const intervals = candles.slice(1).map((c, i) => c.time-candles[i].time)
        .filter(value => Number.isFinite(value) && value > 0).sort((a,b)=>a-b);
    if (!intervals.length) return fallback;
    const middle = Math.floor(intervals.length/2);
    return intervals.length%2 ? intervals[middle] : (intervals[middle-1]+intervals[middle])/2;
}

export function verticalLabelTime(anchor, candles, interval = medianInterval(candles)) {
    const index = nearestCandleIndex(candles, anchor.time);
    if (index < 0) return null;
    return Math.round(anchor.time + anchor.offset*interval);
}

export function rectangleHandlePositions(rect) {
    const mx=(rect.left+rect.right)/2, my=(rect.top+rect.bottom)/2;
    return [{id:'nw',x:rect.left,y:rect.top},{id:'n',x:mx,y:rect.top},
        {id:'ne',x:rect.right,y:rect.top},{id:'e',x:rect.right,y:my},
        {id:'se',x:rect.right,y:rect.bottom},{id:'s',x:mx,y:rect.bottom},
        {id:'sw',x:rect.left,y:rect.bottom},{id:'w',x:rect.left,y:my}];
}

export function resizeRectangle(bounds, handle, logical, price) {
    let {left,right,top,bottom}=bounds;
    if (handle.includes('w')) left=logical;
    if (handle.includes('e')) right=logical;
    if (handle.includes('n')) top=price;
    if (handle.includes('s')) bottom=price;
    return {left:Math.min(left,right),right:Math.max(left,right),
        top:Math.max(top,bottom),bottom:Math.min(top,bottom)};
}

export function snapVerticalAnchor(anchor, candles, logical) {
    return snapToBar(anchor, candles, Math.round(logical));
}
