export class DrawingTools {
    constructor(api,store,primitive,toolbar) {
        this.api=api; this.store=store; this.primitive=primitive; this.toolbar=toolbar;
        this.tool='select'; this.sticky=false; this.pending=null; this.draft=null;
        this.drag=null; this.magnet=false; this.enabled=false;
        const chartOptions=api.chart.options();
        this.originalScroll=JSON.parse(JSON.stringify(chartOptions.handleScroll));
        this.originalScale=JSON.parse(JSON.stringify(chartOptions.handleScale));
        this.bind();
    }
    bind() {
        const el=this.api.container;
        el.addEventListener('pointerdown',event=>this.safe(()=>this.down(event)),true);
        el.addEventListener('pointermove',event=>this.safe(()=>this.move(event)),true);
        el.addEventListener('pointerup',event=>this.safe(()=>this.up(event)),true);
        el.addEventListener('pointercancel',()=>this.safe(()=>this.abortActiveTool()),true);
        window.addEventListener('keydown',event=>this.safe(()=>this.key(event)));
        window.addEventListener('blur',()=>this.safe(()=>this.abortActiveTool()));
    }
    selectTool(tool,sticky=false) {
        this.cancelGesture(); this.tool=tool; this.sticky=sticky; this.draft=null;
        this.applyOptions(); this.toolbar.update(this); this.primitive.requestUpdate();
    }
    isActive() { return this.enabled && this.tool!=='select' || !!this.drag; }
    applyOptions() {
        const active=this.isActive(),container=this.api.container;
        container.style.cursor=active?'crosshair':''; container.style.touchAction=active?'none':'';
        this.api.chart.applyOptions({handleScroll:active?{pressedMouseMove:false,horzTouchDrag:false,vertTouchDrag:false}:this.originalScroll,
            handleScale:active?{mouseWheel:false,pinch:false}:this.originalScale});
        const entry=document.querySelector('.limit-entry');if(entry)entry.hidden=active;
    }
    point(event) {
        const bounds=this.api.container.getBoundingClientRect(),x=event.clientX-bounds.left,y=event.clientY-bounds.top;
        const scale=this.api.chart.timeScale(),candles=this.api.getCandles();
        let anchor=this.api.geometry.anchorFromPixel(x,y,candles,v=>scale.coordinateToLogical(v),
            value=>this.api.series.coordinateToPrice(value));
        if(!anchor)return null;
        const logical=scale.coordinateToLogical(x);
        if(this.tool==='vline')anchor=this.api.geometry.snapVerticalAnchor(anchor,candles,logical);
        else if(this.magnet)anchor=this.api.geometry.snapToOHLC(anchor,candles,logical,y,
            value=>this.api.series.priceToCoordinate(value),10,this.api.getVisibleCandleCount());
        return {x,y,logical,anchor};
    }
    down(event) {
        if(!this.enabled||this.isOverlay(event.target))return;
        const point=this.point(event); if(!point)return;
        if(this.tool==='select') { this.beginSelection(event,point); return; }
        event.stopPropagation(); event.preventDefault();
        const first=this.draft||point.anchor;
        const start=this.draft?this.pointFromAnchor(this.draft):point;
        this.pending={start:{...start,anchor:first},last:point,dragged:false,second:!!this.draft};
        this.api.container.setPointerCapture(event.pointerId); this.applyOptions();
    }
    isOverlay(target) {
        return !!target.closest('.limit-level,.limit-action-wrap,.limit-risk-handle,.position-risk-handle,.risk-handle,.position-level,.position-info,.risk-zone,.risk-clear-x,#limit-add,#limit-menu,.playback-float');
    }
    beginSelection(event,point) {
        const hit=this.primitive.hitTest(point.x,point.y); if(!hit){this.store.selectedId=null;this.toolbar.update(this);return;}
        event.stopPropagation(); event.preventDefault(); this.store.selectedId=hit.drawing.id;
        this.drag={drawing:hit.drawing,part:hit.part,handle:hit.handle,start:point,
            original:hit.drawing.points.map(anchor=>({...anchor})),before:this.store.begin()};
        this.api.container.setPointerCapture(event.pointerId); this.applyOptions();
        this.toolbar.update(this); this.primitive.requestUpdate();
    }
    move(event) {
        if(!this.enabled)return;
        const point=this.point(event); if(!point)return;
        if(this.pending) {
            const constrained=this.constrainTrendline(point,event,this.pending.start);
            this.pending.last=constrained;
            if(Math.hypot(point.x-this.pending.start.x,point.y-this.pending.start.y)>5)this.pending.dragged=true;
            this.primitive.preview={type:this.tool,points:[this.pending.start.anchor,constrained.anchor]};
            this.primitive.requestUpdate(); return;
        }
        if(this.draft) { const constrained=this.constrainTrendline(point,event,this.pointFromAnchor(this.draft));this.primitive.preview={type:this.tool,points:[this.draft,constrained.anchor]};this.primitive.requestUpdate();return; }
        if(this.tool==='hline'||this.tool==='vline') { this.primitive.preview={type:this.tool,points:[point.anchor]};this.primitive.requestUpdate();return; }
        if(this.drag) { this.updateDrag(point); this.primitive.requestUpdate(); return; }
        if(this.tool==='select') this.updateCursor(point);
    }
    up(event) {
        try {
            if(this.pending)this.finishCreate(event);
            else if(this.drag)this.finishDrag();
        } finally { this.applyOptions(); this.toolbar.update(this); this.primitive.requestUpdate(); }
    }
    finishCreate(event) {
        let point=this.point(event);const pending=this.pending; if(!point)return;
        point=this.constrainTrendline(point,event,pending.start);
        const onePoint=this.tool==='hline'||this.tool==='vline';
        if(onePoint)this.create([point.anchor]);
        else if(pending.dragged)this.create([pending.start.anchor,point.anchor]);
        else if(pending.second)this.create([this.draft,point.anchor]);
        else { this.draft=point.anchor;this.primitive.preview={type:this.tool,points:[this.draft,point.anchor]}; }
        this.pending=null;
    }
    constrainTrendline(point,event,start) {
        if(this.tool!=='trendline'||!event.shiftKey||!start)return point;
        const dx=point.x-start.x,dy=point.y-start.y;
        const x=Math.abs(dx)>=Math.abs(dy)?point.x:start.x,y=Math.abs(dx)>=Math.abs(dy)?start.y:point.y;
        const scale=this.api.chart.timeScale(),candles=this.api.getCandles();
        const anchor=this.api.geometry.anchorFromPixel(x,y,candles,v=>scale.coordinateToLogical(v),value=>this.api.series.coordinateToPrice(value));
        return anchor?{...point,x,y,anchor}:point;
    }
    pointFromAnchor(anchor) {
        const scale=this.api.chart.timeScale(),candles=this.api.getCandles();
        const resolved=this.api.geometry.resolveAnchor(anchor,candles,n=>scale.logicalToCoordinate(n),value=>this.api.series.priceToCoordinate(value));
        return {...resolved,anchor};
    }
    create(points) {
        const type=this.tool;
        if(['trendline','ray'].includes(type)&&this.pixelDistance(points[0],points[1])<4) {
            this.toolbar.message('Choose two points at least 4 px apart.'); return;
        }
        const drawing=this.store.add(type,points,points[0].time);
        if(!drawing) { this.toolbar.message('This dataset already has 500 drawings.');return; }
        this.draft=null;this.primitive.preview=null;
        if(!this.sticky)this.tool='select';
    }
    pixelDistance(a,b) {
        const scale=this.api.chart.timeScale(),candles=this.api.getCandles();
        const p=a=>this.api.geometry.resolveAnchor(a,candles,n=>scale.logicalToCoordinate(n),
            value=>this.api.series.priceToCoordinate(value));
        const first=p(a),second=p(b); return Math.hypot(first.x-second.x,first.y-second.y);
    }
    updateDrag(point) {
        const drag=this.drag,drawing=drag.drawing;
        if(drawing.type==='rectangle'&&drag.part==='handle')this.resizeRect(point);
        else if(drag.part==='body')this.moveBody(point);
        else this.moveAnchor(point);
    }
    moveAnchor(point) {
        const drag=this.drag,drawing=drag.drawing,index=drag.handle==='p1'?1:0;
        if(drawing.type==='hline')drawing.points[0]={...drag.original[0],price:point.anchor.price};
        else if(drawing.type==='vline')drawing.points[0]=point.anchor;
        else drawing.points[index]=point.anchor;
    }
    moveBody(point) {
        const drag=this.drag,drawing=drag.drawing,scale=this.api.chart.timeScale();
        const dx=point.logical-drag.start.logical;
        const basePrice=this.api.series.coordinateToPrice(drag.start.y),nowPrice=this.api.series.coordinateToPrice(point.y);
        const logarithmic=this.api.isLogScale?.()&&basePrice>0&&nowPrice>0;
        const priceDelta=logarithmic?Math.log(nowPrice/basePrice):nowPrice-basePrice;
        for(let i=0;i<drag.original.length;i++) {
            const old=drag.original[i],index=this.api.geometry.nearestCandleIndex(this.api.getCandles(),old.time);
            const logical=index+old.offset+dx;
            drawing.points[i]=this.api.geometry.anchorFromLogicalPrice(logical,
                this.api.geometry.shiftPriceByScale(old.price,priceDelta,logarithmic),this.api.getCandles());
        }
        if(drawing.type==='hline')drawing.points[0]={...drag.original[0],price:nowPrice};
        if(drawing.type==='vline')drawing.points[0]=this.api.geometry.snapVerticalAnchor(drawing.points[0],this.api.getCandles(),
            this.api.geometry.nearestCandleIndex(this.api.getCandles(),drag.original[0].time)+drag.original[0].offset+dx);
    }
    resizeRect(point) {
        const drag=this.drag,drawing=drag.drawing,scale=this.api.chart.timeScale(),original=drag.original;
        const aIndex=this.api.geometry.nearestCandleIndex(this.api.getCandles(),original[0].time)+original[0].offset;
        const bIndex=this.api.geometry.nearestCandleIndex(this.api.getCandles(),original[1].time)+original[1].offset;
        const bounds=this.api.geometry.normalizeRect({logical:aIndex,price:original[0].price},{logical:bIndex,price:original[1].price});
        const next=this.api.geometry.resizeRectangle(bounds,drag.handle,point.logical,point.anchor.price);
        drawing.points=[this.api.geometry.anchorFromLogicalPrice(next.left,next.top,this.api.getCandles()),
            this.api.geometry.anchorFromLogicalPrice(next.right,next.bottom,this.api.getCandles())];
    }
    finishDrag() { this.store.commit(this.drag.before);this.drag=null; }
    updateCursor(point) {
        const hit=this.primitive.hitTest(point.x,point.y),cursor=hit&&hit.cursor|| (hit?'move':'');
        this.api.container.style.cursor=cursor;
    }
    cancelGesture() {
        if(this.drag) { this.drag.drawing.points=this.drag.original; this.drag=null; }
        this.pending=null;this.draft=null;this.primitive.preview=null;
    }
    cancel() {
        try { this.cancelGesture(); }
        finally { this.applyOptions();this.toolbar.update(this);this.primitive.requestUpdate(); }
    }
    key(event) {
        if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))return;
        if(event.key==='Escape'){this.cancel();this.store.selectedId=null;this.selectTool('select');return;}
        if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();this.store.removeSelected();this.refresh();return;}
        if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z') { event.preventDefault();event.shiftKey?this.store.redo():this.store.undo();this.refresh();return; }
        if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='y'){event.preventDefault();this.store.redo();this.refresh();return;}
        if(event.altKey){const map={t:'trendline',h:'hline',r:'ray',v:'vline',b:'rectangle'};if(map[event.key.toLowerCase()])this.selectTool(map[event.key.toLowerCase()]);}
    }
    refresh(){this.primitive.requestUpdate();this.toolbar.update(this);}
    safe(action) {
        try { action(); }
        catch(error) { console.error('Drawing interaction failed; chart controls were restored.',error);this.abortActiveTool(); }
    }
    abortActiveTool() {
        this.cancelGesture();this.tool='select';this.sticky=false;
        this.applyOptions();this.toolbar.update(this);this.primitive.requestUpdate();
    }
}
