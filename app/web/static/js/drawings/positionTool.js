// Lightweight Charts 4.2.3 ISeriesPrimitive implementation for risk/reward positions.
export class PositionDrawing {
    constructor(api, model, changed) { this.api=api; this.model=model; this.changed=changed; this.request=()=>{}; this.selected=false; this.hoveredId=null; this.hoverStartedAt=0; this.animationFrame=null; }
    attached({chart,series,requestUpdate}) { this.chart=chart; this.series=series; this.request=requestUpdate; }
    detached() { this.chart=null; this.series=null; }
    setHovered(id) {
        if(this.hoveredId===id)return;
        this.hoveredId=id;this.hoverStartedAt=id?performance.now():0;this.request();
    }
    paneViews() { return [{zOrder:()=> 'top', renderer:()=>({draw:target=>target.useBitmapCoordinateSpace(({context,horizontalPixelRatio,verticalPixelRatio})=>{
        context.save(); context.scale(horizontalPixelRatio,verticalPixelRatio); this.draw(context); context.restore();
    })})}]; }
    coordinates(d) {
        const candles=this.api.getCandles(), ts=this.api.chart.timeScale();
        const logical=timeToLogical(d.entryTime,candles), width=Number.isFinite(d.widthBars)?Math.max(2,Math.min(500,d.widthBars)):20;
        const x0=ts.logicalToCoordinate(logical),spacing=ts.options().barSpacing||6;
        // Keep the edge to the right of the entry. Width remains measured in bars,
        // so zooming changes its pixel size while avoiding reversed rectangles.
        const x1=Number.isFinite(x0)?x0+width*spacing:NaN;
        return {logical,x0,x1,ye:this.api.series.priceToCoordinate(d.entryPrice),ys:this.api.series.priceToCoordinate(d.slPrice),yt:this.api.series.priceToCoordinate(d.tpPrice)};
    }
    draw(c) {
        const candles=this.api.getCandles(); if(!candles.length)return;
        for(const d of this.model.items){const p=this.coordinates(d); if(![p.x0,p.x1,p.ye,p.ys,p.yt].every(Number.isFinite))continue;
            const risk=Math.abs(d.entryPrice-d.slPrice),reward=Math.abs(d.tpPrice-d.entryPrice),units=d.units||10000;
            const outcome=d.linkedTradeId&&this.api.getTradeResult(d.linkedTradeId);c.save();if(outcome)c.globalAlpha=.48;c.fillStyle='rgba(8,153,129,.20)';c.fillRect(p.x0,Math.min(p.ye,p.yt),p.x1-p.x0,Math.abs(p.yt-p.ye));
            c.fillStyle='rgba(242,54,69,.20)';c.fillRect(p.x0,Math.min(p.ye,p.ys),p.x1-p.x0,Math.abs(p.ys-p.ye));
            this.drawPricePath(c,d,p,candles);
            c.strokeStyle='#d1d4dc';c.lineWidth=1;c.beginPath();c.moveTo(p.x0,p.ye);c.lineTo(p.x1,p.ye);c.stroke();
            if(this.hoveredId===d.id) {
                const progress=Math.min(1,(performance.now()-this.hoverStartedAt)/180), eased=1-Math.pow(1-progress,3);
                c.save();c.globalAlpha=eased;c.translate(-12*(1-eased),0);
                c.font='12px Arial';c.fillStyle='#d1d4dc'; c.fillText(`Entry ${d.entryPrice.toFixed(5)}  ${units} units`,p.x0+5,p.ye-5);
                c.fillStyle='#34d399';c.fillText(`TP ${d.tpPrice.toFixed(5)}  +${(reward/this.api.pipSize()).toFixed(1)} pips · ${this.api.money(reward*units*this.api.quoteUsd())} (${(reward/d.entryPrice*100).toFixed(2)}%)`,p.x0+5,Math.min(p.ye,p.yt)+15);
                c.fillStyle='#fb7185';c.fillText(`SL ${d.slPrice.toFixed(5)}  −${(risk/this.api.pipSize()).toFixed(1)} pips · ${this.api.money(risk*units*this.api.quoteUsd())} (${(risk/d.entryPrice*100).toFixed(2)}%)`,p.x0+5,Math.min(p.ye,p.ys)+15);
                if(outcome){c.fillStyle='#94a3b8';c.fillText(outcome,p.x1-48,Math.min(p.ys,p.yt)-6);}
                c.fillText(`R:R ${risk?(reward/risk).toFixed(2):'—'}`,p.x0+5,p.ys>p.ye?Math.min(p.ys,p.ye)-5:Math.max(p.ys,p.ye)+14);
                c.restore();
                if(progress<1&&!this.animationFrame)this.animationFrame=requestAnimationFrame(()=>{this.animationFrame=null;this.request();});
            }
            if(this.model.selectedId===d.id||this.hoveredId===d.id){c.fillStyle='#fff';c.strokeStyle='#2563eb';c.lineWidth=1.5;for(const [x,y] of [[p.x1,p.yt],[p.x1,p.ys],[p.x1,p.ye]]){c.fillRect(x-4,y-4,8,8);c.strokeRect(x-4,y-4,8,8);}}
            c.restore();
        }
    }
    drawPricePath(c,d,p,candles) {
        const ts=this.api.chart.timeScale();
        const startLogical=p.logical,startX=p.x0,visibleRight=this.api.container?.clientWidth||Infinity;
        let touched=false,originX=startX,lastX=startX,lastPrice=d.entryPrice,exit=null;
        c.save();c.beginPath();c.rect(Math.max(0,startX),0,Math.max(0,Math.min(p.x1,visibleRight)-Math.max(0,startX)),this.api.container?.clientHeight||100000);c.clip();
        for(let i=0;i<candles.length;i++) {
            const candle=candles[i],logical=timeToLogical(candle.time,candles);
            if(logical<startLogical)continue;
            const x=ts.logicalToCoordinate(logical);if(!Number.isFinite(x)||x>p.x1||x>visibleRight)break;
            if(!touched) {
                if(candle.low>d.entryPrice||candle.high<d.entryPrice)continue;
                touched=true;originX=x;
            }
            let price=candle.close;
            const stopTouched=d.side==='long'?candle.low<=d.slPrice:candle.high>=d.slPrice;
            const targetTouched=d.side==='long'?candle.high>=d.tpPrice:candle.low<=d.tpPrice;
            if(stopTouched){price=d.slPrice;exit='sl';}
            else if(targetTouched){price=d.tpPrice;exit='tp';}
            lastX=x;lastPrice=price;
            if(exit)break;
        }
        if(touched) {
            const endY=this.api.series.priceToCoordinate(lastPrice),positive=d.side==='long'?lastPrice>=d.entryPrice:lastPrice<=d.entryPrice;
            if(Number.isFinite(endY)) {
                c.fillStyle=exit==='sl'?'rgba(130,20,30,.42)':exit==='tp'?'rgba(0,105,75,.42)':positive?'rgba(0,105,75,.34)':'rgba(130,20,30,.34)';
                c.fillRect(originX,Math.min(p.ye,endY),Math.max(1,lastX-originX),Math.abs(endY-p.ye));
                c.strokeStyle=positive?'#089981':'#f23645';c.lineWidth=2;c.setLineDash([2,4]);c.lineCap='round';
                c.beginPath();c.moveTo(originX,p.ye);c.lineTo(lastX,endY);c.stroke();
            }
        }
        c.restore();
    }
    add(side,time,price) {
        const ts=this.api.chart.timeScale(), spacing=ts.options().barSpacing||6;
        // Start every placement at the same screen size; the saved bar/price anchors
        // then let subsequent chart zooms stretch or compress it naturally.
        const widthPixels=120,totalHeight=60,widthBars=Math.max(2,Math.min(2000,widthPixels/spacing));
        const entryY=this.api.series.priceToCoordinate(price), slY=entryY+(side==='long'?1:-1)*totalHeight/3, tpY=entryY-(side==='long'?1:-1)*totalHeight*2/3;
        const sl=this.api.series.coordinateToPrice(slY)||price*(side==='long'?.999:1.001),tp=this.api.series.coordinateToPrice(tpY)||price*(side==='long'?1.002:.998);
        const d={id:'posdraw-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7),side,entryTime:time,entryPrice:price,slPrice:sl,tpPrice:tp,widthBars,riskPct:1,linkedTradeId:null,units:10000};
        this.model.items.push(d);this.changed();this.request();return d;
    }
    hit(x,y) { for(const d of [...this.model.items].reverse()){const p=this.coordinates(d);if(![p.x0,p.x1,p.ye,p.ys,p.yt].every(Number.isFinite))continue;
        if(Math.abs(x-p.x1)<9&&Math.abs(y-p.yt)<9)return {d,key:'tp',p};
        if(Math.abs(x-p.x1)<9&&Math.abs(y-p.ys)<9)return {d,key:'sl',p};
        if(Math.abs(x-p.x1)<9&&Math.abs(y-p.ye)<9)return {d,key:'width',p};
        if(x>=p.x0&&x<=p.x1&&Math.abs(y-p.ye)<8)return {d,key:'entry',p};
        if(x>=p.x0&&x<=p.x1&&y>=Math.min(p.ys,p.yt)&&y<=Math.max(p.ys,p.yt))return {d,key:'body',p};}return null; }
    persist() { try{localStorage.setItem('position-drawings-v1:'+this.api.symbol,JSON.stringify(this.model.items));}catch(_){} }
}

function timeToLogical(time,candles) {
    if(!candles.length||!Number.isFinite(time))return NaN;
    let low=0,high=candles.length;
    while(low<high){const mid=(low+high)>>1;if(candles[mid].time<time)low=mid+1;else high=mid;}
    if(low===0){const step=candles.length>1?candles[1].time-candles[0].time:60;return (time-candles[0].time)/(step||60);}
    if(low===candles.length){const last=candles.length-1,step=candles.length>1?candles[last].time-candles[last-1].time:60;return last+(time-candles[last].time)/(step||60);}
    const before=candles[low-1].time,after=candles[low].time,span=after-before;
    return low-1+(span>0?(time-before)/span:0);
}
