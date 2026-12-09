import test from 'node:test';
import assert from 'node:assert/strict';
import { clipRayToRect, distancePointToSegment, distancePointToRay, normalizeRect,
    hitTestHandle, hitTestRect, hitTestPriority, anchorFromPixel, resolveAnchor, snapToBar,
    snapToOHLC, snapVerticalAnchor, rectangleHandlePositions, resizeRectangle,
    medianInterval, verticalLabelTime, shiftPriceByScale } from './geometry.js';

const rectangle={left:0,top:0,right:10,bottom:10};
const candles=[{time:100,open:10,high:12,low:8,close:11},
    {time:160,open:11,high:13,low:9,close:12},{time:220,open:12,high:14,low:10,close:13}];

test('clips rays in all eight directions, including exact vertical and horizontal',()=>{
    for(const [dx,dy] of [[1,1],[1,0],[1,-1],[0,-1],[-1,-1],[-1,0],[-1,1],[0,1]]){
        const segment=clipRayToRect({x:5,y:5},{x:5+dx,y:5+dy},rectangle);
        assert.ok(segment);assert.ok(segment.every(p=>p.x>=0&&p.x<=10&&p.y>=0&&p.y<=10));
        const end=segment[1];assert.ok((dx===0?end.x===5:true)&&(dy===0?end.y===5:true));
    }
    const left=clipRayToRect({x:8,y:5},{x:6,y:5},rectangle);
    assert.deepEqual(left,[{x:8,y:5},{x:0,y:5}]);
    assert.equal(clipRayToRect({x:2,y:2},{x:2,y:2},rectangle),null);
    assert.equal(distancePointToRay({x:3,y:2},{x:2,y:2},{x:2,y:2}),1);
});

test('finite segment distance is correct at endpoints and midpoint',()=>{
    const a={x:0,y:0},b={x:10,y:0};
    assert.equal(distancePointToSegment({x:0,y:3},a,b),3);
    assert.equal(distancePointToSegment({x:5,y:3},a,b),3);
    assert.equal(distancePointToSegment({x:10,y:3},a,b),3);
    assert.equal(distancePointToSegment({x:15,y:0},a,b),5);
});

test('rectangle bounds normalize and handles flip cleanly when crossing',()=>{
    assert.deepEqual(normalizeRect({logical:4,price:2},{logical:1,price:8}),
        {left:1,right:4,top:8,bottom:2});
    const bounds={left:1,right:4,top:8,bottom:2};
    assert.deepEqual(resizeRectangle(bounds,'w',6,5),{left:4,right:6,top:8,bottom:2});
    assert.deepEqual(resizeRectangle(bounds,'nw',5,1),{left:4,right:5,top:2,bottom:1});
    const handles=rectangleHandlePositions({left:0,right:10,top:0,bottom:10});
    assert.equal(handles.length,8);
    assert.equal(handles.find(handle=>handle.id==='n').x,5);
    assert.equal(handles.find(handle=>handle.id==='w').y,5);
});

test('handle hit testing takes priority, and later drawings win ties',()=>{
    const old={id:'old'},latest={id:'latest'};
    const candidates=[{drawing:old,handles:[],bodyHit:true},
        {drawing:latest,handles:[{id:'p0',x:10,y:10}],bodyHit:true}];
    assert.deepEqual(hitTestPriority({x:10,y:10},candidates),
        {drawing:latest,part:'handle',handle:'p0',cursor:'pointer'});
    assert.equal(hitTestPriority({x:10,y:10},[{drawing:old,bodyHit:true},{drawing:latest,bodyHit:true}]).drawing,latest);
    assert.equal(hitTestHandle({x:9,y:10},[{id:'h',x:20,y:10}]),null);
    assert.equal(hitTestRect({x:5,y:5},{left:0,right:10,top:0,bottom:10}),true);
});

test('anchor conversion round trips before first and beyond last candle',()=>{
    for(const logical of [-2.25,1.35,5.5]) {
        const anchor=anchorFromPixel(logical,1.25,candles,x=>x,y=>y);
        assert.ok(Math.abs(resolveAnchor(anchor,candles,x=>x,y=>y).x-logical)<1e-9);
    }
});

test('logarithmic anchor conversion and projected trendline hit testing round trip',()=>{
    const priceToCoordinate=price=>-Math.log(price)*100;
    const coordinateToPrice=coordinate=>Math.exp(-coordinate/100);
    const price=1.25,anchor=anchorFromPixel(1.35,priceToCoordinate(price),candles,x=>x,coordinateToPrice);
    const projected=resolveAnchor(anchor,candles,x=>x,priceToCoordinate);
    assert.ok(Math.abs(anchor.price-price)<1e-12);
    assert.ok(Math.abs(projected.y-priceToCoordinate(price))<1e-12);

    const first={x:0,y:priceToCoordinate(1)},last={x:10,y:priceToCoordinate(16)};
    const geometricMidpoint={x:5,y:priceToCoordinate(4)};
    assert.ok(distancePointToSegment(geometricMidpoint,first,last)<1e-9,
        'the projected segment passes through the geometric-price midpoint');
    assert.ok(Math.abs(priceToCoordinate(8.5)-geometricMidpoint.y)>50,
        'linear-price interpolation is not used for a log-projected segment');
    const drawing={id:'log-trendline'};
    assert.deepEqual(hitTestPriority(geometricMidpoint,[{drawing,bodyHit:
        distancePointToSegment(geometricMidpoint,first,last)<=6}]),
    {drawing,part:'body',cursor:'move'});
    assert.equal(shiftPriceByScale(2,Math.log(1.5),true),3);
    assert.equal(shiftPriceByScale(2,1,false),3);
});

test('bar, OHLC and vertical snapping; median interval extrapolates future labels',()=>{
    const anchor={time:160,offset:.49,price:10.2};
    assert.deepEqual(snapToBar(anchor,candles,1.3),{time:160,offset:0,price:10.2});
    const magnet=snapToOHLC(anchor,candles,1.3,12,(price)=>price,10);
    assert.equal(magnet.price,12);
    assert.equal(snapToOHLC(anchor,candles,1.3,12,price=>price,10,1).price,10.2,
        'magnet must not read OHLC from unrevealed candles');
    assert.deepEqual(snapVerticalAnchor(anchor,candles,2.4),{time:220,offset:0,price:10.2});
    assert.equal(medianInterval(candles),60);
    assert.equal(verticalLabelTime({time:220,offset:2,price:0},candles),340);
});
