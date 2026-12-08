import * as geometry from './geometry.js';
import { DrawingStore } from './store.js';
import { DrawingsPrimitive } from './primitive.js';
import { DrawingTools } from './tools.js';
import { DrawingToolbar } from './toolbar.js';
import { PositionDrawingManager } from './drawingManager.js';

let state=null;

// chart.js may pause at top-level await while loading execution presets. Wait
// for its integration instead of permanently skipping toolbar setup.
window.addEventListener('drawing-chart-ready',initialize,{once:true});

function initialize() {
    if(state)return;
    try {
        const api=window.drawingChartIntegration;
        const root=document.getElementById('drawing-toolbar');
        if(!api) return;
        if(!root)throw new Error('Chart drawing integration is unavailable.');
        const toolbar=new DrawingToolbar(root,document.getElementById('drawing-properties'),
            document.getElementById('drawing-clear-confirm'));
        state={api,root,toolbar,store:null,primitive:null,tools:null,enabled:false};
        state.positionManager=new PositionDrawingManager(api,root);
        window.addEventListener('drawing-position-tool',()=>{if(state.tools)state.tools.selectTool('select');});
        connectToolbar();
        window.addEventListener('drawing-dataset-loaded',event=>safeDatasetLoad(event.detail.datasetKey));
        window.addEventListener('drawing-candles-changed',()=>updateToolbarEnabled());
        api.chart.timeScale().subscribeVisibleLogicalRangeChange(()=>redraw());
        api.chart.timeScale().subscribeSizeChange(()=>redraw());
        api.chart.subscribeCrosshairMove(()=>redraw());
        if(api.getDatasetKey())loadDataset(api.getDatasetKey());
        updateToolbarEnabled();
        if(['localhost','127.0.0.1','::1'].includes(location.hostname)) {
            window.__drawings={get store(){return state&&state.store;},
                get drawings(){return state&&state.store?state.store.items:[];},
                get toolbar(){return state&&state.root?Array.from(state.root.querySelectorAll('button')).map(button=>({
                    name:button.getAttribute('aria-label'),disabled:button.disabled,pressed:button.getAttribute('aria-pressed')})):[];},
                get api(){return state&&state.api;},
                get primitive(){return state&&state.primitive;},
                get activeTool(){return state&&state.tools?state.tools.tool:null;}};
        }
    } catch(error) {
        console.error('Drawing toolkit initialization failed; chart controls remain available.',error);
    }
}

function connectToolbar() {
    const toolbar=state.toolbar,root=state.root;
    toolbar.onTool=(tool,sticky)=>state.tools.selectTool(tool,sticky);
    toolbar.onMagnet=()=>{state.tools.magnet=!state.tools.magnet;toolbar.update(state.tools);};
    toolbar.onVisibility=()=>{
        const hide=state.store.items.some(item=>!item.hidden);state.store.setHidden(hide);redraw();toolbar.update(state.tools);
    };
    toolbar.onDelete=()=>{state.store.removeSelected();redraw();toolbar.update(state.tools);};
    toolbar.onClear=()=>{state.store.clear();state.positionManager.clearAll();redraw();toolbar.update(state.tools);};
    toolbar.onStyle=(style,commit=true)=>styleDrawing(style,commit);
    root.addEventListener('pointerdown',event=>event.stopPropagation());
    document.addEventListener('pointerdown',event=>{
        if(!state||!state.toolbar.props)return;
        if(!root.contains(event.target)&&!state.toolbar.props.contains(event.target))state.toolbar.props.hidden=true;
    });
}

function styleDrawing(style,commit) {
    if(!state.store)return;
    if(!state.styleBefore)state.styleBefore=state.store.begin();
    const drawing=state.store.items.find(item=>item.id===state.store.selectedId);
    state.store.setDefaultStyle(drawing?.type||state.tools.tool,style);
    if(drawing){Object.assign(drawing.style,style);state.primitive.requestUpdate();}
    if(commit){state.store.commit(state.styleBefore);state.styleBefore=null;}
}

function safeDatasetLoad(key) {
    try { loadDataset(key); }
    catch(error) { console.error('Drawing dataset load failed; chart controls remain available.',error); }
    finally { updateToolbarEnabled(); }
}

function loadDataset(key) {
    const candles=state.api.getCandles();
    if(!key)return;
    if(state.tools)state.tools.cancel();
    if(state.primitive)state.api.series.detachPrimitive(state.primitive);
    state.store=new DrawingStore(key);state.store.snapMissingTimes(candles);
    state.primitive=new DrawingsPrimitive({...state.api,geometry},state.store);
    state.api.series.attachPrimitive(state.primitive);
    if(!state.tools)state.tools=new DrawingTools({...state.api,geometry},state.store,state.primitive,state.toolbar);
    else {state.tools.store=state.store;state.tools.primitive=state.primitive;}
    state.toolbar.update(state.tools);redraw();
}

function updateToolbarEnabled() {
    if(!state)return;
    const hasCandles=state.api.getCandles().length>0;
    state.enabled=hasCandles;
    if(state.tools) {
        state.tools.enabled=hasCandles;
        if(!hasCandles)state.tools.selectTool('select');
    }
    state.toolbar.setEnabled(hasCandles);
    if(state.tools)state.toolbar.update(state.tools);
}

function redraw() {
    if(state&&state.primitive)state.primitive.requestUpdate();
}

initialize();
