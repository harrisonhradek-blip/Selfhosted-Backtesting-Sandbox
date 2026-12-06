export const DRAWING_TYPES = Object.freeze({ rectangle:2, trendline:2, hline:1, ray:2, vline:1 });
export const DRAWING_COLORS = Object.freeze(['#2563eb','#dc2626','#16a34a','#9333ea','#f59e0b','#0f172a']);
const STYLE_KEY='eurusd-drawing-styles-v1';
const DEFAULT_STYLE=Object.freeze({color:DRAWING_COLORS[0],width:2,dash:'solid',fill:15});
const STYLE_TYPES=Object.keys(DRAWING_TYPES);
const MAX_DRAWINGS = 500;
const MAX_HISTORY = 100;

export class DrawingStore {
    constructor(key) {
        this.key=key; this.items=[]; this.selectedId=null; this.counter=0;
        this.defaultStyles=Object.fromEntries(STYLE_TYPES.map(type=>[type,{...DEFAULT_STYLE}]));
        try {
            const saved=JSON.parse(localStorage.getItem(STYLE_KEY));
            if(saved&&typeof saved==='object') {
                // Migrate the former shared style to each drawing type as its initial preference.
                const legacy=isValidStyle(saved)?saved:null;
                for(const type of STYLE_TYPES) {
                    const candidate=saved[type]||legacy;
                    if(isValidStyle(candidate))this.defaultStyles[type]={...DEFAULT_STYLE,...candidate};
                }
            }
        } catch (_) {}
        this.undoStack=[]; this.redoStack=[]; this.writeTimer=null; this.load();
    }
    load() {
        try {
            const raw=localStorage.getItem(this.storageKey());
            if (!raw) return;
            const data=JSON.parse(raw);
            if (data.schemaVersion!==1 || !Array.isArray(data.drawings)) return;
            this.items=data.drawings.filter(isValidDrawing).slice(0,MAX_DRAWINGS);
            this.counter=Number.isSafeInteger(data.counter) ? Math.max(data.counter,this.items.length) : this.items.length;
        } catch (_) { this.items=[]; }
    }
    storageKey() { return 'eurusd-drawings-v1:'+this.key; }
    setDefaultStyle(type,style) {
        if(!this.defaultStyles[type])return;
        Object.assign(this.defaultStyles[type],style);
        try { localStorage.setItem(STYLE_KEY,JSON.stringify(this.defaultStyles)); } catch (_) {}
    }
    persist() {
        clearTimeout(this.writeTimer);
        this.writeTimer=setTimeout(() => {
            try { localStorage.setItem(this.storageKey(),JSON.stringify(this.serialize())); } catch (_) {}
        },300);
    }
    snapshot() { return JSON.stringify(this.items); }
    begin() { return this.snapshot(); }
    commit(before) {
        if (before===this.snapshot()) return false;
        this.undoStack.push(before);
        if (this.undoStack.length>MAX_HISTORY) this.undoStack.shift();
        this.redoStack=[]; this.persist(); return true;
    }
    add(type,points,time) {
        if (!DRAWING_TYPES[type] || this.items.length>=MAX_DRAWINGS) return null;
        const before=this.begin(), drawing={id:'d'+(++this.counter),type,
            points:points.map(point=>({...point})),style:{color:this.defaultStyles[type].color,width:this.defaultStyles[type].width,dash:this.defaultStyles[type].dash},createdAt:time};
        if (type==='rectangle') drawing.style.fill=this.defaultStyles[type].fill;
        this.items.push(drawing); this.selectedId=drawing.id; this.commit(before); return drawing;
    }
    update(id,fn) {
        const drawing=this.items.find(item=>item.id===id);
        if (!drawing) return false;
        const before=this.begin(); fn(drawing); return this.commit(before);
    }
    removeSelected() { this.remove(this.selectedId); }
    remove(id) {
        const before=this.begin(); this.items=this.items.filter(item=>item.id!==id);
        if (this.commit(before)) this.selectedId=null;
    }
    clear() { const before=this.begin(); this.items=[]; this.selectedId=null; this.commit(before); }
    setHidden(hidden) {
        const before=this.begin(); this.items.forEach(item=>{item.hidden=hidden;}); this.commit(before);
    }
    undo() {
        if (!this.undoStack.length) return false;
        this.redoStack.push(this.snapshot()); this.items=JSON.parse(this.undoStack.pop());
        this.persist(); return true;
    }
    redo() {
        if (!this.redoStack.length) return false;
        this.undoStack.push(this.snapshot()); this.items=JSON.parse(this.redoStack.pop());
        if (this.undoStack.length>MAX_HISTORY) this.undoStack.shift();
        this.persist(); return true;
    }
    snapMissingTimes(candles) {
        if (!candles.length) return;
        const before=this.begin();
        for (const drawing of this.items) for (const point of drawing.points) {
            if (!candles.some(candle=>candle.time===point.time)) {
                let low=0,high=candles.length;
                while(low<high){const mid=(low+high)>>1;if(candles[mid].time<point.time)low=mid+1;else high=mid;}
                const index=Math.max(0,Math.min(candles.length-1,low));
                const prev=Math.max(0,index-1),nearest=Math.abs(candles[prev].time-point.time)<=Math.abs(candles[index].time-point.time)?prev:index;
                point.time=candles[nearest].time;
            }
        }
        if(this.snapshot()!==before)this.persist();
    }
    serialize() { return {schemaVersion:1,counter:this.counter,drawings:this.items}; }
}

export function isValidDrawing(drawing) {
    if (!drawing || typeof drawing!=='object' || !DRAWING_TYPES[drawing.type] ||
        !Array.isArray(drawing.points) || drawing.points.length!==DRAWING_TYPES[drawing.type] ||
        typeof drawing.id!=='string' || !Number.isFinite(drawing.createdAt)) return false;
    if (!drawing.points.every(point=>point && Number.isFinite(point.time) &&
        Number.isFinite(point.offset) && Number.isFinite(point.price))) return false;
    if (drawing.hidden!==undefined && typeof drawing.hidden!=='boolean') return false;
    const style=drawing.style;
    if (!style || !/^#[\da-f]{6}$/i.test(style.color) || ![1,2,3,4].includes(style.width) ||
        !['solid','dashed','dotted'].includes(style.dash)) return false;
    return drawing.type!=='rectangle' || (Number.isFinite(style.fill) && style.fill>=0 && style.fill<=40);
}

function isValidStyle(style) {
    return !!style&&/^#[\da-f]{6}$/i.test(style.color)&&[1,2,3,4].includes(style.width)&&
        ['solid','dashed','dotted'].includes(style.dash)&&Number.isFinite(style.fill)&&style.fill>=0&&style.fill<=40;
}
