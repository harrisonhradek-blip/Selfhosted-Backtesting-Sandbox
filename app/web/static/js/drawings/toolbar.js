import { DRAWING_COLORS } from './store.js';

const TOOLS=[['select','Select'],['trendline','Trendline'],['hline','Horizontal line'],
    ['ray','Ray'],['vline','Vertical line'],['rectangle','Rectangle']];
const ICONS={select:'M5 3l14 10-7 1-3 7z',trendline:'M4 19L20 5',hline:'M4 12h16',
    ray:'M4 19L20 5m-6 0h6v6',vline:'M12 4v16',rectangle:'M4 5h16v14H4z',
    magnet:'M6 4v7a6 6 0 0 0 12 0V4h-4v7a2 2 0 0 1-4 0V4z',
    visibility:'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    delete:'M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 3v7m4-7v7',clear:'M4 6h16M9 6V4h6v2m3 0-1 14H7L6 6'};

export class DrawingToolbar {
    constructor(root,props,confirm) {
        this.root=root;this.props=props;this.confirm=confirm;this.messageNode=null;
        this.build();this.buildProperties();
    }
    build() {
        for(const [tool,label] of TOOLS)this.button(tool,label,()=>this.onTool(tool));
        const divider=document.createElement('span');divider.className='drawing-divider';divider.setAttribute('role','separator');this.root.append(divider);
        this.button('magnet','Magnet',()=>this.onMagnet());
        this.button('visibility','Hide/show all drawings',()=>this.onVisibility());
        this.button('delete','Delete selected',()=>this.onDelete());
        this.button('clear','Clear all',()=>this.openClear());
        this.confirm.querySelector('[data-action="confirm"]').addEventListener('click',()=>{this.onClear();this.confirm.hidden=true;});
        this.confirm.querySelector('[data-action="cancel"]').addEventListener('click',()=>{this.confirm.hidden=true;});
    }
    button(id,label,handler) {
        const button=document.createElement('button');button.type='button';button.dataset.tool=id;
        button.title=label;button.setAttribute('aria-label',label);button.setAttribute('aria-pressed','false');
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
        const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',ICONS[id]);svg.append(path);button.append(svg);
        button.addEventListener('click',handler);
        button.addEventListener('dblclick',()=>{if(TOOLS.some(tool=>tool[0]===id))this.onTool(id,true);});
        this.root.append(button);
    }
    buildProperties() {
        const label=document.createElement('span');label.textContent='Color';this.props.append(label);
        for(const color of DRAWING_COLORS){const button=document.createElement('button');button.type='button';button.className='drawing-swatch';button.style.backgroundColor=color;button.title=color;button.setAttribute('aria-label','Color '+color);button.addEventListener('click',()=>this.onStyle({color}));this.props.append(button);}
        const customLabel=document.createElement('label');customLabel.className='drawing-custom-color';customLabel.title='Choose a custom color';customLabel.setAttribute('aria-label','Choose a custom color');customLabel.textContent='+';
        const custom=document.createElement('input');custom.type='color';custom.value='#2563eb';custom.setAttribute('aria-label','Choose a custom color');custom.addEventListener('input',()=>this.onStyle({color:custom.value}));customLabel.append(custom);this.props.append(customLabel);this.customColor=custom;
        this.addSelect('Width',[1,2,3,4],value=>this.onStyle({width:Number(value)}));
        this.addSelect('Line style',['solid','dashed','dotted'],value=>this.onStyle({dash:value}));
        const fillLabel=document.createElement('label');fillLabel.textContent='Fill';const range=document.createElement('input');range.type='range';range.min='0';range.max='40';range.step='1';range.setAttribute('aria-label','Rectangle fill opacity');range.addEventListener('input',()=>this.onStyle({fill:Number(range.value)},false));range.addEventListener('change',()=>this.onStyle({fill:Number(range.value)},true));fillLabel.append(range);this.props.append(fillLabel);this.fillInput=range;
    }
    addSelect(label,values,change) {
        const field=document.createElement('label');field.textContent=label;const select=document.createElement('select');select.setAttribute('aria-label',label);
        values.forEach(value=>{const option=document.createElement('option');option.value=value;option.textContent=String(value);select.append(option);});
        select.addEventListener('change',()=>change(select.value));field.append(select);this.props.append(field);
    }
    openClear() { this.confirm.hidden=false;this.confirm.querySelector('[data-action="confirm"]').focus(); }
    setEnabled(enabled) {
        for(const button of this.root.querySelectorAll('button')){
            button.disabled=!enabled;button.title=enabled?button.getAttribute('aria-label'):'Load candles to use drawing tools';
        }
    }
    update(state) {
        this.root.querySelectorAll('button[data-tool]').forEach(button=>{
            const active=button.dataset.tool===state.tool;
            button.setAttribute('aria-pressed',String(active || button.dataset.tool==='magnet'&&state.magnet));
        });
        const selected=state.store.items.find(item=>item.id===state.store.selectedId);
        this.props.hidden=!state.enabled||!selected||!!state.pending||!!state.drag||state.tool!=='select';
        if(selected)this.syncProperties(selected);
    }
    syncProperties(drawing) {
        const selects=this.props.querySelectorAll('select');selects[0].value=String(drawing.style.width);selects[1].value=drawing.style.dash;
        this.fillInput.value=String(drawing.style.fill??15);this.fillInput.parentElement.hidden=drawing.type!=='rectangle';
        this.props.querySelectorAll('.drawing-swatch').forEach(button=>button.setAttribute('aria-pressed',String(button.style.backgroundColor===cssColor(drawing.style.color))));
        this.customColor.value=drawing.style.color;
    }
    message(text) {
        if(!this.messageNode){this.messageNode=document.createElement('div');this.messageNode.className='drawing-message';this.messageNode.setAttribute('role','status');this.root.append(this.messageNode);}
        this.messageNode.textContent=text;this.messageNode.hidden=false;
    }
    onTool(){} onMagnet(){} onVisibility(){} onDelete(){} onClear(){} onStyle(){}
}
function cssColor(hex) { const n=parseInt(hex.slice(1),16);return `rgb(${n>>16}, ${(n>>8)&255}, ${n&255})`; }
