import test from 'node:test';
import assert from 'node:assert/strict';
import { DrawingStore, isValidDrawing } from './store.js';
import { DrawingsPrimitive } from './primitive.js';

const anchor=(time=100,price=1,offset=0)=>({time,offset,price});
function memoryStorage() {
    const values=new Map();
    return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),values};
}
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:memoryStorage()});
function primitiveFor(store) {
    const candles=[{time:100},{time:160},{time:220}];
    const chart={timeScale:()=>({logicalToCoordinate:value=>value,coordinateToLogical:value=>value}),paneSize:()=>({width:400,height:200})};
    const series={priceToCoordinate:value=>value,coordinateToPrice:value=>value};
    return new DrawingsPrimitive({chart,series,container:{clientWidth:400,clientHeight:200},getCandles:()=>candles,geometry:{}},store);
}

test('create, move, restyle, delete and clear undo/redo; new changes clear redo',()=>{
    const store=new DrawingStore('sequence');
    const drawing=store.add('trendline',[anchor(),anchor(160,2)],100);
    assert.equal(store.items.length,1);store.undo();assert.equal(store.items.length,0);store.redo();
    store.update(drawing.id,item=>{item.points[1].price=3;});assert.equal(store.items[0].points[1].price,3);
    store.undo();assert.equal(store.items[0].points[1].price,2);
    store.update(drawing.id,item=>{item.style.color='#dc2626';});store.undo();
    store.remove(drawing.id);assert.equal(store.items.length,0);store.undo();assert.equal(store.items.length,1);
    store.clear();assert.equal(store.items.length,0);store.undo();assert.equal(store.items.length,1);
    store.undo();store.add('hline',[anchor()],100);assert.equal(store.redoStack.length,0);
});

test('history is capped at one hundred steps',()=>{
    const store=new DrawingStore('history');store.add('hline',[anchor()],100);
    for(let i=0;i<110;i++)store.update('d1',drawing=>{drawing.points[0].price=i;});
    assert.equal(store.undoStack.length,100);
});

test('serialization validates schema and rejects malformed entries',()=>{
    const good={id:'d1',type:'rectangle',points:[anchor(),anchor(160,2)],
        style:{color:'#2563eb',width:2,dash:'solid',fill:15},createdAt:100};
    assert.equal(isValidDrawing(good),true);
    assert.equal(isValidDrawing({...good,type:'ray',points:[anchor()]}),false);
    assert.equal(isValidDrawing({...good,points:[{time:NaN,offset:0,price:1},anchor()]}),false);
    assert.equal(isValidDrawing({...good,style:{...good.style,fill:80}}),false);
    assert.equal(isValidDrawing({...good,hidden:'yes'}),false);
    const storage=memoryStorage();Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage});
    storage.setItem('eurusd-drawings-v1:invalid',JSON.stringify({schemaVersion:5,drawings:[good]}));
    assert.equal(new DrawingStore('invalid').items.length,0);
});

test('persistence round trip and dataset isolation',async()=>{
    const storage=memoryStorage();Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage});
    const first=new DrawingStore('eurusd:one');first.add('hline',[anchor()],100);
    await new Promise(resolve=>setTimeout(resolve,320));
    const restored=new DrawingStore('eurusd:one'),different=new DrawingStore('eurusd:two');
    assert.deepEqual(restored.items,first.items);assert.equal(different.items.length,0);
});

test('missing anchor times snap to nearest candle without changing price',()=>{
    const store=new DrawingStore('snap');const drawing=store.add('hline',[anchor(150,1.5)],100);
    store.snapMissingTimes([{time:100},{time:200}]);
    assert.equal(drawing.points[0].time,100);assert.equal(drawing.points[0].price,1.5);
});

test('drawing cap, hide persistence and hidden drawings cannot be hit',()=>{
    const store=new DrawingStore('cap');
    for(let i=0;i<500;i++)store.add('hline',[anchor(100,i)],100);
    assert.equal(store.add('hline',[anchor()],100),null);
    store.setHidden(true);assert.ok(store.items.every(item=>item.hidden));
    store.items[0].hidden=true;
    const primitive=primitiveFor(store);store.selectedId=store.items[0].id;
    assert.equal(primitive.hitTest(0,1),null);
});
