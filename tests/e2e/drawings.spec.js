import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const base='http://127.0.0.1:5123';
const root=process.cwd();
const candles=Array.from({length:800},(_,index)=>{
    const time=Date.UTC(2024,0,1)/1000+index*60,open=1.09+Math.sin(index/12)*.002;
    return {time,open,high:open+.001,low:open-.001,close:open+Math.sin(index)*.0002};
});

async function waitForServer(tries=80) {
    for(let i=0;i<tries;i++) {
        try { if((await fetch(base)).ok)return; } catch (_) {}
        await new Promise(resolve=>setTimeout(resolve,250));
    }
    throw new Error('Local template test server did not start.');
}

async function chartPoint(page,x,y) {
    const bounds=await page.locator('#chart-container').boundingBox();
    return {x:bounds.x+x,y:bounds.y+y};
}

async function chooseTool(page,label) { await page.getByRole('button',{name:label,exact:true}).click(); }

async function drawDrag(page,label,x,y) {
    await chooseTool(page,label);const a=await chartPoint(page,x,y),b=await chartPoint(page,x+45,y+35);
    await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:5});await page.mouse.up();
}

async function drawClicks(page,label,x,y) {
    await chooseTool(page,label);const a=await chartPoint(page,x,y),b=await chartPoint(page,x+45,y+35);
    await page.mouse.click(a.x,a.y);await page.mouse.move(b.x,b.y);await page.mouse.click(b.x,b.y);
}

async function pixelForDrawing(page,id,part='body') {
    const offset=await page.evaluate(({id,part})=>{
        const {api,drawings}=window.__drawings,drawing=drawings.find(item=>item.id===id);
        const candles=api.getCandles(),scale=api.chart.timeScale(),series=api.series;
        const points=drawing.points.map(anchor=>{
            const index=candles.findIndex(candle=>candle.time===anchor.time);
            return {x:scale.logicalToCoordinate(index+anchor.offset),y:series.priceToCoordinate(anchor.price)};
        });
        const size=api.chart.paneSize();
        if(drawing.type==='hline')return {x:size.width/2,y:points[0].y};
        if(drawing.type==='vline')return {x:points[0].x,y:size.height/2};
        if(part==='nw')return {x:Math.min(points[0].x,points[1].x),y:Math.min(points[0].y,points[1].y)};
        if(part==='p1')return points[1];
        if(drawing.type==='trendline'||drawing.type==='ray')return {x:points[0].x*.75+points[1].x*.25,y:points[0].y*.75+points[1].y*.25};
        return {x:(points[0].x+points[1].x)/2,y:(points[0].y+points[1].y)/2};
    },{id,part});
    const bounds=await page.locator('#chart-container').boundingBox();
    return {x:bounds.x+offset.x,y:bounds.y+offset.y};
}

async function dragAt(page,point,dx,dy) {
    await page.mouse.move(point.x,point.y);await page.mouse.down();
    await page.mouse.move(point.x+dx,point.y+dy,{steps:4});await page.mouse.up();
}

async function moveDrawingBody(page,type) {
    const drawing=await page.evaluate(type=>window.__drawings.drawings.find(item=>item.type===type),type);
    const before=JSON.stringify(drawing.points),point=await pixelForDrawing(page,drawing.id);
    await page.getByRole('button',{name:'Select',exact:true}).click();
    await dragAt(page,point,18,12);
    const after=await page.evaluate(id=>JSON.stringify(window.__drawings.drawings.find(item=>item.id===id).points),drawing.id);
    assert.notEqual(after,before,type+' body should move');return drawing.id;
}

async function resizeEndpoint(page,id) {
    const before=await page.evaluate(id=>JSON.stringify(window.__drawings.drawings.find(item=>item.id===id).points),id);
    await dragAt(page,await pixelForDrawing(page,id,'p1'),18,14);
    const after=await page.evaluate(id=>JSON.stringify(window.__drawings.drawings.find(item=>item.id===id).points),id);
    assert.notEqual(after,before,'endpoint handle should resize the drawing');
}

async function resizeRectangle(page,id) {
    const before=await page.evaluate(id=>JSON.stringify(window.__drawings.drawings.find(item=>item.id===id).points),id);
    await dragAt(page,await pixelForDrawing(page,id,'nw'),-14,-12);
    const after=await page.evaluate(id=>JSON.stringify(window.__drawings.drawings.find(item=>item.id===id).points),id);
    assert.notEqual(after,before,'rectangle corner handle should resize the bounds');
}

async function loadRange(page,start,end) {
    await page.locator('#start-date').fill(start);await page.locator('#end-date').fill(end);
    await page.getByRole('button',{name:'Confirm',exact:true}).click();
    await page.waitForFunction(key=>window.__drawings?.store?.key===key,`eurusd:${start}:${end}`);
    await page.waitForFunction(()=>window.__drawings?.toolbar?.length&&window.__drawings.toolbar.every(button=>!button.disabled));
}

async function exerciseDrawings(page) {
    await drawDrag(page,'Rectangle',130,90);await drawClicks(page,'Rectangle',210,90);
    await drawDrag(page,'Trendline',150,200);await drawClicks(page,'Trendline',240,200);
    await chooseTool(page,'Horizontal line');await page.mouse.click(...Object.values(await chartPoint(page,300,120)));
    await chooseTool(page,'Horizontal line');await page.mouse.click(...Object.values(await chartPoint(page,350,150)));
    await drawDrag(page,'Ray',160,260);await drawClicks(page,'Ray',250,260);
    await chooseTool(page,'Vertical line');await page.mouse.click(...Object.values(await chartPoint(page,320,100)));
    await chooseTool(page,'Vertical line');await page.mouse.click(...Object.values(await chartPoint(page,370,100)));
    return page.evaluate(()=>window.__drawings.drawings.map(drawing=>drawing.type));
}

const server=createServer(async(request,response)=>{
    if(request.url==='/') {
        const [layout,template]=await Promise.all([
            readFile(path.join(root,'app/web/templates/layout.html'),'utf8'),
            readFile(path.join(root,'app/web/templates/index.html'),'utf8')]);
        const content=template.match(/\{% block content %\}([\s\S]*?)\{% endblock %\}/)[1];
        const scripts=template.match(/\{% block scripts %\}([\s\S]*?)\{% endblock %\}/)[1];
        const rendered=layout.replace("{% block content %}{% endblock %}",content)
            .replace("{% block scripts %}{% endblock %}",scripts)
            .replace(/\{\{\s*url_for\('static',\s*filename='([^']+)'\)\s*\}\}/g,'/static/$1');
        response.writeHead(200,{'content-type':'text/html'});response.end(rendered);return;
    }
    const url=new URL(request.url,base);
    if(url.pathname.startsWith('/static/')) {
        const filename=path.resolve(root,'app/web',url.pathname.slice(1));
        const data=await readFile(filename);const type=filename.endsWith('.js')?'text/javascript':filename.endsWith('.css')?'text/css':'application/octet-stream';
        response.writeHead(200,{'content-type':type});response.end(data);return;
    }
    response.writeHead(404);response.end();
});
let browser;
let flaskProcess=null;
let usedTemplateHarness=false;
try {
    flaskProcess=await startFlaskIfAvailable();
    if(!flaskProcess) {
        usedTemplateHarness=true;server.listen(5123,'127.0.0.1');await waitForServer();
    }
    browser=await chromium.launch({headless:true});
    const page=await browser.newPage();
    await page.route('**/api/candles**',route=>route.fulfill({status:200,contentType:'application/json',
        body:JSON.stringify({symbol:'EURUSD',count:candles.length,candles})}));
    await page.goto(base);await page.waitForSelector('#drawing-toolbar button');
    assert.ok(await page.locator('#drawing-toolbar button[disabled]').count()>0);
    assert.equal(await page.locator('#drawing-toolbar button').first().getAttribute('title'),'Load candles to use drawing tools');
    await loadRange(page,'2024-01-01','2024-01-02');
    assert.equal(await page.locator('#drawing-toolbar button:disabled').count(),0);
    assert.equal(await page.getByRole('button',{name:'Magnet',exact:true}).getAttribute('aria-pressed'),'false');
    await page.locator('#add-chart-panel').click();
    assert.equal(await page.locator('.chart-pane-secondary:visible').count(),1);
    assert.equal(await page.locator('.timeframe-button.is-active').getAttribute('data-timeframe'),await page.locator('#secondary-timeframe').inputValue());
    await page.locator('#secondary-timeframe').selectOption('1M');
    assert.equal(await page.locator('.timeframe-button.is-active').getAttribute('data-timeframe'),'1M');
    await page.locator('#chart-container').click({position:{x:80,y:80}});
    assert.equal(await page.locator('.timeframe-button.is-active').getAttribute('data-timeframe'),'1m');
    await page.locator('#secondary-chart-container').click({position:{x:80,y:80}});
    assert.equal(await page.locator('.timeframe-button.is-active').getAttribute('data-timeframe'),'1M');
    await page.getByRole('button',{name:'3m',exact:true}).click();
    assert.equal(await page.locator('#secondary-timeframe').inputValue(),'3m');
    assert.equal(await page.evaluate(()=>window.getTimeframe()),'1m','changing the secondary pane must not change the primary timeframe');
    await page.locator('#chart-container').click({position:{x:80,y:80}});
    assert.equal(await page.locator('.timeframe-button.is-active').getAttribute('data-timeframe'),'1m');
    await page.getByRole('button',{name:'5m',exact:true}).click();
    assert.equal(await page.evaluate(()=>window.getTimeframe()),'5m');
    assert.equal(await page.locator('#secondary-timeframe').inputValue(),'3m','changing the primary pane must preserve the secondary timeframe');
    await page.locator('#secondary-timeframe').selectOption('5m');
    await page.locator('#chart-container').click({position:{x:80,y:80}});
    await page.getByRole('button',{name:'1m',exact:true}).click();
    await page.locator('#add-chart-panel').click();
    await page.locator('#add-chart-panel').click();
    assert.equal(await page.locator('.chart-pane-secondary:visible').count(),3);
    assert.equal(await page.locator('#add-chart-panel').isDisabled(),true,'panel count must stop at four');
    const paneCenters=await page.locator('.chart-stage > .chart-pane-secondary:visible').evaluateAll(elements=>elements.map(element=>{
        const box=element.getBoundingClientRect();return {x:box.x+box.width/2,y:box.y+box.height/2};
    }));
    const primaryCenter=await page.locator('#chart-pane-main').evaluate(element=>{const box=element.getBoundingClientRect();return {x:box.x+box.width/2,y:box.y+box.height/2};});
    assert.ok(paneCenters[0].x>primaryCenter.x&&Math.abs(paneCenters[0].y-primaryCenter.y)<2,'Pane B should be top right');
    assert.ok(Math.abs(paneCenters[1].x-primaryCenter.x)<2&&paneCenters[1].y>primaryCenter.y,'Pane C should be bottom left');
    assert.ok(paneCenters[2].x>primaryCenter.x&&paneCenters[2].y>primaryCenter.y,'Pane D should be bottom right');
    await page.locator('#quaternary-chart-container').click({position:{x:80,y:80}});
    assert.equal(await page.locator('.timeframe-button.is-active').getAttribute('data-timeframe'),'5m');
    await page.getByRole('button',{name:'15m',exact:true}).click();
    assert.equal(await page.locator('#quaternary-timeframe').inputValue(),'15m');
    assert.equal(await page.locator('#secondary-timeframe').inputValue(),'5m');
    await page.locator('#remove-chart-panel').click();
    assert.equal(await page.locator('.chart-pane-secondary:visible').count(),2);
    await page.locator('#remove-chart-panel').click();
    await page.locator('#remove-chart-panel').click();
    assert.equal(await page.locator('.chart-pane-secondary:visible').count(),0);
    assert.equal(await page.locator('#remove-chart-panel').isDisabled(),true,'one primary panel must always remain');
    // Exercise the chart crosshair limit menu through real pointer clicks and
    // verify each side creates a visible draft with its matching confirmation.
    const tradeChart=await page.locator('#chart-container').boundingBox();
    await page.mouse.move(tradeChart.x+tradeChart.width*.45,tradeChart.y+tradeChart.height*.45);
    const limitAdd=page.locator('#limit-add');
    await limitAdd.waitFor({state:'visible'});
    await limitAdd.click();
    const limitMenu=page.locator('#limit-menu');
    await limitMenu.locator('[data-limit-side="buy"]').click();
    await page.locator('.limit-level.is-draggable').waitFor({state:'visible'});
    assert.equal(await page.locator('.limit-action').textContent(),'Confirm buy');
    await page.locator('.limit-cancel-x').click();
    await page.mouse.move(tradeChart.x+tradeChart.width*.45,tradeChart.y+tradeChart.height*.45);
    await limitAdd.click();
    await limitMenu.locator('[data-limit-side="sell"]').click();
    await page.locator('.limit-level.is-draggable').waitFor({state:'visible'});
    assert.equal(await page.locator('.limit-action').textContent(),'Confirm sell');
    await page.locator('.limit-cancel-x').click();
    await chooseTool(page,'Trendline');
    assert.equal(await page.evaluate(()=>window.__drawings.activeTool),'trendline','toolbar remains clickable during start-card fade');
    await page.keyboard.press('Escape');
    await page.getByRole('button',{name:'Magnet',exact:true}).click();
    assert.equal(await page.getByRole('button',{name:'Magnet',exact:true}).getAttribute('aria-pressed'),'true');
    await page.getByRole('button',{name:'Magnet',exact:true}).click();
    await page.getByRole('button',{name:'Trendline',exact:true}).dblclick();
    assert.equal(await page.evaluate(()=>window.__drawings.activeTool),'trendline');
    await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>window.__drawings.activeTool),'select');
    const blankScreenshot=await page.screenshot();
    const types=await exerciseDrawings(page);
    for(const type of ['rectangle','trendline','hline','ray','vline'])assert.ok(types.includes(type),type+' was not created');
    const moved={};
    for(const type of ['rectangle','trendline','hline','ray','vline'])moved[type]=await moveDrawingBody(page,type);
    await resizeEndpoint(page,moved.trendline);await resizeEndpoint(page,moved.ray);
    await resizeRectangle(page,moved.rectangle);

    const screenshot=await page.screenshot();assert.ok(screenshot.length>1000,'chart screenshot should contain rendered drawings');
    assert.notDeepEqual(screenshot,blankScreenshot,'drawings should alter the rendered chart');
    assert.ok(await page.evaluate(()=>window.__drawings.primitive.priceAxisViews().some(view=>view.visible()&&view.text())));
    assert.ok(await page.evaluate(()=>window.__drawings.primitive.timeAxisViews().some(view=>view.visible()&&view.text())));
    const before=await page.evaluate(()=>window.__drawings.drawings.length);
    await page.keyboard.press('Control+z');await page.keyboard.press('Control+Shift+z');
    assert.equal(await page.evaluate(()=>window.__drawings.drawings.length),before);

    await page.getByRole('button',{name:'Select',exact:true}).click();
    await page.mouse.click(...Object.values(await pixelForDrawing(page,moved.rectangle)));
    await page.getByRole('button',{name:'Color #dc2626'}).click();
    await page.getByRole('combobox',{name:'Width'}).selectOption('3');
    await page.getByRole('combobox',{name:'Line style'}).selectOption('dotted');
    const opacity=page.locator('[aria-label="Rectangle fill opacity"]');
    await opacity.evaluate(element=>{element.value='30';element.dispatchEvent(new Event('input',{bubbles:true}));element.dispatchEvent(new Event('change',{bubbles:true}));});
    assert.ok(await page.evaluate(()=>window.__drawings.drawings.some(d=>d.style.color==='#dc2626'&&d.style.width===3&&d.style.dash==='dotted'&&d.style.fill===30)));
    await page.keyboard.press('Control+z');
    assert.equal(await page.evaluate(id=>window.__drawings.drawings.find(d=>d.id===id).style.fill,moved.rectangle),15);
    await page.keyboard.press('Control+Shift+z');
    await page.getByRole('button',{name:'Hide/show all drawings'}).click();
    assert.ok(await page.evaluate(()=>window.__drawings.drawings.every(d=>d.hidden===true)));
    const hiddenPoint=await pixelForDrawing(page,moved.rectangle),chartBox=await page.locator('#chart-container').boundingBox();
    assert.equal(await page.evaluate(({x,y})=>window.__drawings.primitive.hitTest(x,y),
        {x:hiddenPoint.x-chartBox.x,y:hiddenPoint.y-chartBox.y}),null);
    await page.getByRole('button',{name:'Hide/show all drawings'}).click();

    const visibleBefore=await page.evaluate(()=>window.getVisibleCandleCount());
    const initialRange=await page.evaluate(()=>window.__drawings.api.chart.timeScale().getVisibleLogicalRange());
    const pane=await page.evaluate(()=>window.__drawings.api.chart.paneSize());
    const bounds=await page.locator('#chart-container').boundingBox();
    await page.mouse.move(bounds.x+pane.width*.5,bounds.y+80);await page.mouse.wheel(0,-250);
    await page.waitForTimeout(100);
    const zoomedRange=await page.evaluate(()=>window.__drawings.api.chart.timeScale().getVisibleLogicalRange());
    assert.notDeepEqual(zoomedRange,initialRange,'wheel should zoom the chart');
    await dragAt(page,{x:bounds.x+pane.width*.65,y:bounds.y+80},-260,0);
    const pannedRange=await page.evaluate(()=>window.__drawings.api.chart.timeScale().getVisibleLogicalRange());
    assert.notDeepEqual(pannedRange,zoomedRange,'empty-chart drag should pan the chart');
    const futureX=pane.width-30;
    const futureLogical=await page.evaluate(x=>window.__drawings.api.chart.timeScale().coordinateToLogical(x),futureX);
    assert.ok(futureLogical>visibleBefore,'panning should reveal a blank future area');
    await chooseTool(page,'Vertical line');
    await page.mouse.click(bounds.x+futureX,bounds.y+110);
    const future=await page.evaluate(()=>window.__drawings.drawings.at(-1));
    const futureAnchor=JSON.stringify(future.points[0]);
    const storedLogical=await page.evaluate(anchor=>{
        const candles=window.__drawings.api.getCandles(),index=candles.findIndex(candle=>candle.time===anchor.time);
        return index+anchor.offset;
    },future.points[0]);
    assert.ok(future.type==='vline'&&storedLogical>visibleBefore,'future vertical line should sit beyond the replay cursor');
    await page.getByRole('button',{name:'Next candle'}).click();
    assert.equal(await page.evaluate(()=>JSON.stringify(window.__drawings.drawings.at(-1).points[0])),futureAnchor);
    await page.waitForFunction(()=>document.querySelector('.limit-entry.is-crosshair-active'));
    await page.locator('#limit-add').click();await page.locator('[data-limit-side="buy"]').click();
    await page.waitForSelector('.limit-level');

    await page.getByRole('button',{name:'Select',exact:true}).click();
    await page.keyboard.press('Delete');assert.equal(await page.evaluate(()=>window.__drawings.drawings.length),before);
    await page.keyboard.press('Control+z');assert.equal(await page.evaluate(()=>window.__drawings.drawings.length),before+1);
    await page.getByRole('button',{name:'Clear all'}).click();
    await page.getByRole('button',{name:'Clear',exact:true}).click();
    assert.equal(await page.evaluate(()=>window.__drawings.drawings.length),0);
    await page.keyboard.press('Control+z');assert.equal(await page.evaluate(()=>window.__drawings.drawings.length),before+1);
    const restoredCount=await page.evaluate(()=>window.__drawings.drawings.length);

    await page.waitForTimeout(350);await page.reload();await page.waitForFunction(()=>window.__drawings?.drawings?.length>0);
    assert.equal(await page.evaluate(()=>window.__drawings.drawings.length),restoredCount);
    await page.getByRole('button',{name:'Change timeframe'}).click();
    await loadRange(page,'2024-02-01','2024-02-02');
    assert.equal(await page.evaluate(()=>window.__drawings.drawings.length),0);

    const emptyPage=await browser.newPage();
    await emptyPage.route('**/api/candles**',route=>route.fulfill({status:200,contentType:'application/json',
        body:JSON.stringify({symbol:'EURUSD',count:0,candles:[]})}));
    await emptyPage.goto(base);await emptyPage.locator('#start-date').fill('2024-05-01');
    await emptyPage.locator('#end-date').fill('2024-05-02');
    await emptyPage.getByRole('button',{name:'Confirm',exact:true}).click();
    await emptyPage.waitForFunction(()=>document.getElementById('chart-status').textContent==='No candles in this range');
    assert.ok(await emptyPage.locator('#drawing-toolbar button:disabled').count()>0);
    await emptyPage.unroute('**/api/candles**');
    await emptyPage.route('**/api/candles**',route=>route.fulfill({status:502,contentType:'application/json',
        body:JSON.stringify({error:{message:'fixture load failure'}})}));
    await emptyPage.locator('#start-date').fill('2024-06-01');await emptyPage.locator('#end-date').fill('2024-06-02');
    await emptyPage.getByRole('button',{name:'Confirm',exact:true}).click();
    await emptyPage.waitForFunction(()=>document.getElementById('chart-status').textContent==='fixture load failure');
    assert.ok(await emptyPage.locator('#drawing-toolbar button:disabled').count()>0);
    await emptyPage.close();
    console.log(usedTemplateHarness?'Drawing browser checks passed with the local template harness.':'Drawing browser checks passed against Flask.');
} finally {
    if(browser)await browser.close();if(server.listening)server.close();if(flaskProcess)flaskProcess.kill();
}

async function startFlaskIfAvailable() {
    const child=spawn(process.env.PYTHON||'python',['-c',
        'from app import create_app; create_app().run(port=5123, debug=False, use_reloader=False)'],
        {cwd:root,stdio:'ignore'});
    const launched=await new Promise(resolve=>{
        child.once('spawn',()=>resolve(true));child.once('error',()=>resolve(false));
        setTimeout(()=>resolve(false),1500);
    });
    if(!launched){child.kill();return null;}
    try { await waitForServer(24);return child; }
    catch(_){child.kill();return null;}
}
