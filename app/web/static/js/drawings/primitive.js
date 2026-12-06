import { resolveAnchor, normalizeRect, clipRayToRect, distancePointToSegment,
    distancePointToRay, hitTestPriority, hitTestRect, rectangleHandlePositions,
    verticalLabelTime, medianInterval } from './geometry.js';

export class DrawingsPrimitive {
    constructor(api,store) { this.api=api;this.store=store;this.update=()=>{};this.preview=null; }
    attached({chart,series,requestUpdate}) { this.chart=chart;this.series=series;this.update=requestUpdate; }
    detached() { this.chart=null;this.series=null; }
    requestUpdate() { if(this.update)this.update(); }
    paneViews() {
        return [{zOrder:()=> 'bottom',renderer:()=>this.renderer('fills')},
            {zOrder:()=> 'normal',renderer:()=>this.renderer('lines')},
            {zOrder:()=> 'top',renderer:()=>this.renderer('handles')}];
    }
    priceAxisViews() {
        return this.store.items.filter(item=>item.type==='hline'&&!item.hidden).map(item=>{
            const price=item.points[0].price,y=this.api.series.priceToCoordinate(price);
            const text=this.api.series.priceFormatter().format(price);
            return axisView(y,item.style.color,item.style.color,text);
        });
    }
    timeAxisViews() {
        const candles=this.api.getCandles().slice(0,this.api.getVisibleCandleCount()),interval=medianInterval(candles,60);
        return this.store.items.filter(item=>item.type==='vline'&&!item.hidden).map(item=>{
            const anchor=item.points[0],index=this.api.geometry.nearestCandleIndex(candles,anchor.time);
            const x=this.api.chart.timeScale().logicalToCoordinate(index+anchor.offset);
            const time=verticalLabelTime(anchor,candles,interval);
            return axisView(x,item.style.color,item.style.color,formatAxisTime(time));
        });
    }
    renderer(layer) {
        const primitive=this;
        return {draw(target) {
            target.useBitmapCoordinateSpace(({context,horizontalPixelRatio,verticalPixelRatio,bitmapSize})=>{
                context.save();context.beginPath();context.rect(0,0,bitmapSize.width,bitmapSize.height);context.clip();
                context.scale(horizontalPixelRatio,verticalPixelRatio);primitive.draw(context,layer);context.restore();
            });
        }};
    }
    paneBounds() {
        const size=this.api.chart.paneSize();
        return {left:0,top:0,right:size.width,bottom:size.height,width:size.width,height:size.height};
    }
    pixel(anchor) {
        return resolveAnchor(anchor,this.api.getCandles(),logical=>this.api.chart.timeScale().logicalToCoordinate(logical),
            price=>this.api.series.priceToCoordinate(price));
    }
    draw(context,layer) {
        const bounds=this.paneBounds();
        for(const drawing of this.store.items) {
            if(drawing.hidden)continue;
            const points=drawing.points.map(anchor=>this.pixel(anchor));
            if(points.some(point=>!point))continue;
            if(drawing.type==='rectangle')this.drawRectangle(context,drawing,points,layer);
            else this.drawLineShape(context,drawing,points,layer,bounds);
        }
        if(layer==='handles'&&this.preview)this.drawPreview(context,bounds);
    }
    drawRectangle(context,drawing,points,layer) {
        const bounds=this.rectPixels(points);
        if(layer==='fills') {
            context.fillStyle=alpha(drawing.style.color,drawing.style.fill/100);
            context.fillRect(bounds.left,bounds.top,bounds.right-bounds.left,bounds.bottom-bounds.top);
        } else if(layer==='lines') {
            applyStroke(context,drawing.style);context.strokeRect(bounds.left,bounds.top,
                bounds.right-bounds.left,bounds.bottom-bounds.top);
        } else if(this.store.selectedId===drawing.id) this.drawHandles(context,rectangleHandlePositions(bounds));
    }
    rectPixels(points) {
        const logical=this.api.chart.timeScale(),prices=this.api.series;
        const rect=normalizeRect({logical:logical.coordinateToLogical(points[0].x),price:prices.coordinateToPrice(points[0].y)},
            {logical:logical.coordinateToLogical(points[1].x),price:prices.coordinateToPrice(points[1].y)});
        return {left:logical.logicalToCoordinate(rect.left),right:logical.logicalToCoordinate(rect.right),
            top:prices.priceToCoordinate(rect.top),bottom:prices.priceToCoordinate(rect.bottom)};
    }
    drawLineShape(context,drawing,points,layer,bounds) {
        if(layer==='handles') {
            if(this.store.selectedId===drawing.id)this.drawHandles(context,this.handles(drawing,points,bounds));
            return;
        }
        if(layer!=='lines')return;
        applyStroke(context,drawing.style);
        if(drawing.type==='hline')this.strokeSegment(context,{x:0,y:points[0].y},{x:bounds.right,y:points[0].y});
        if(drawing.type==='vline')this.strokeSegment(context,{x:points[0].x,y:0},{x:points[0].x,y:bounds.bottom});
        if(drawing.type==='trendline')this.strokeSegment(context,points[0],points[1]);
        if(drawing.type==='ray')this.strokeRay(context,points[0],points[1],bounds);
    }
    strokeSegment(context,a,b) { context.beginPath();context.moveTo(a.x,a.y);context.lineTo(b.x,b.y);context.stroke(); }
    strokeRay(context,a,b,bounds) {
        const clipped=clipRayToRect(a,b,bounds);
        if(clipped)this.strokeSegment(context,clipped[0],clipped[1]);
    }
    handles(drawing,points,bounds) {
        if(drawing.type==='rectangle')return rectangleHandlePositions(this.rectPixels(points));
        if(drawing.type==='hline')return [{id:'p0',x:bounds.width/2,y:points[0].y}];
        if(drawing.type==='vline')return [{id:'p0',x:points[0].x,y:bounds.height/2}];
        return [{id:'p0',...points[0]},{id:'p1',...points[1]}];
    }
    drawHandles(context,handles) {
        context.setLineDash([]);context.fillStyle='#fff';context.strokeStyle='#2563eb';context.lineWidth=1.5;
        for(const handle of handles){context.beginPath();context.rect(handle.x-4,handle.y-4,8,8);context.fill();context.stroke();}
    }
    drawPreview(context,bounds) {
        const preview=this.preview,points=preview.points.map(anchor=>this.pixel(anchor));
        if(points.some(point=>!point))return;
        const style={color:'#2563eb',width:2,dash:'dashed'};context.save();context.globalAlpha=.6;applyStroke(context,style);
        if(preview.type==='rectangle'){
            const rect=this.rectPixels(points);context.fillStyle='rgba(37,99,235,.08)';
            context.fillRect(rect.left,rect.top,rect.right-rect.left,rect.bottom-rect.top);context.strokeRect(rect.left,rect.top,rect.right-rect.left,rect.bottom-rect.top);
        } else if(preview.type==='hline')this.strokeSegment(context,{x:0,y:points[0].y},{x:bounds.right,y:points[0].y});
        else if(preview.type==='vline')this.strokeSegment(context,{x:points[0].x,y:0},{x:points[0].x,y:bounds.bottom});
        else if(preview.type==='ray')this.strokeRay(context,points[0],points[1],bounds);
        else this.strokeSegment(context,points[0],points[1]);
        context.restore();
    }
    hitTest(x,y) {
        const scale=this.api.chart.timeScale(),candles=this.api.getCandles(),point={x,y},bounds=this.paneBounds();
        const resolved=this.store.items.filter(item=>!item.hidden).map(drawing=>({drawing,
            points:drawing.points.map(anchor=>resolveAnchor(anchor,candles,n=>scale.logicalToCoordinate(n),
                price=>this.api.series.priceToCoordinate(price)))})).filter(item=>item.points.every(Boolean));
        const candidates=resolved.map(({drawing,points})=>({drawing,
            handles:drawing.id===this.store.selectedId?this.handles(drawing,points,bounds):[],
            bodyHit:this.hitBody(point,drawing,points,bounds)}));
        const hit=hitTestPriority(point,candidates);
        if(hit&&hit.part==='handle')hit.cursor=handleCursor(hit.handle,hit.drawing.type,
            resolved.find(item=>item.drawing.id===hit.drawing.id)?.points);
        return hit;
    }
    hitBody(point,drawing,points,bounds) {
        if(drawing.type==='hline')return Math.abs(point.y-points[0].y)<=6;
        if(drawing.type==='vline')return Math.abs(point.x-points[0].x)<=6;
        if(drawing.type==='rectangle') {
            const rect=this.rectPixels(points),pixelRect={left:Math.min(rect.left,rect.right),right:Math.max(rect.left,rect.right),
                top:Math.min(rect.top,rect.bottom),bottom:Math.max(rect.top,rect.bottom)};
            return hitTestRect(point,pixelRect,6);
        }
        return drawing.type==='ray'?distancePointToRay(point,...points)<=6:distancePointToSegment(point,...points)<=6;
    }
}

function applyStroke(context,style) {
    context.strokeStyle=style.color;context.lineWidth=style.width;
    context.setLineDash(style.dash==='dashed'?[7,5]:style.dash==='dotted'?[2,4]:[]);
}
function alpha(color,opacity) {
    const number=parseInt(color.slice(1),16);
    return `rgba(${number>>16},${number>>8&255},${number&255},${opacity})`;
}
function handleCursor(handle,type,points) {
    if(type==='rectangle')return ({n:'ns-resize',s:'ns-resize',e:'ew-resize',w:'ew-resize',nw:'nwse-resize',se:'nwse-resize',ne:'nesw-resize',sw:'nesw-resize'})[handle];
    if(type==='hline')return 'ns-resize';if(type==='vline')return 'ew-resize';
    const dx=Math.abs(points[1].x-points[0].x),dy=Math.abs(points[1].y-points[0].y);
    if(dx<dy*.5)return 'ns-resize';if(dy<dx*.5)return 'ew-resize';
    return (points[1].x-points[0].x)*(points[1].y-points[0].y)>=0?'nwse-resize':'nesw-resize';
}
function axisView(coordinate,color,background,text) {
    return {coordinate:()=>coordinate,text:()=>text,textColor:()=>'#fff',backColor:()=>background,
        visible:()=>Number.isFinite(coordinate),tickVisible:()=>true};
}
function formatAxisTime(timestamp) {
    if(!Number.isFinite(timestamp))return '';
    return new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',hour:'2-digit',minute:'2-digit'}).format(new Date(timestamp*1000));
}
