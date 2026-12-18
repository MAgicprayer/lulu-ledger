import {readFile,writeFile,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const read=path=>readFile(new URL(path,import.meta.url),'utf8');
const map={};
for(const path of [...(await readdir(new URL('static/assets/',import.meta.url))).map(f=>'static/assets/'+f)]){
 const content=await readFile(new URL(path,import.meta.url));
 const mime=path.endsWith('.svg')?'image/svg+xml':path.endsWith('.png')?'image/png':'image/jpeg';
 map['/'+path.slice(7)]='data:'+mime+';base64,'+content.toString('base64');
}
const inline=async path=>(await read(path)).split('\n').filter(line=>!line.startsWith('import ')).join('\n').replaceAll('export ','');
const domain=await inline('static/currency.js')+'\n'+await inline('static/domain.js')+'\n'+await inline('static/lulu.js')+'\n'+await inline('static/categories.js');
let app=(await read('static/app.js')).split('\n').filter(line=>!line.startsWith('import ')).join('\n');
app=app.replace('function assetMarkup(html){return html;}',`const previewAssets=${JSON.stringify(map)};function assetMarkup(html){return html.replace(/src="([^"]+)"/g,(all,path)=>previewAssets[path]?'src="'+previewAssets[path]+'"':all);}`);
const boot="try{await refresh();}catch(err){if(!state){renderAuth();if(!err.message.includes('请先登录')&&!err.message.includes('登录已过期'))document.querySelector('#auth-error').textContent=err.message;}}";
if(!app.includes(boot))throw Error('Application bootstrap changed: update preview builder');
app=app.replace(boot,"inviteToken='';demo=true;state=makeDemo();render();");
app=app.replace(/let inviteToken=.*?;\n/,"let inviteToken='';\n");
app=app.replace("case 'logout':","case 'logout':toast('这是独立只读预览；正式登录请按部署说明启动应用。');return;case '__unused_logout':");
let typography=await read('static/typography.css');
for(const name of ['noto-sans-sc-ui','nunito','zcool-kuaile-ui']){const bytes=await readFile(new URL('static/fonts/'+name+'.woff',import.meta.url));typography=typography.replace('/fonts/'+name+'.woff','data:font/woff;base64,'+bytes.toString('base64'));}
const css=await read('static/style.css')+'\n'+typography;
const html='<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>噜噜记账 · 手机界面预览</title><style>'+css+'</style></head><body><div id="app"></div><dialog id="modal" aria-label="编辑窗口"></dialog><div id="toast" role="status"></div><script type="module">'+domain+'\n'+app+'</script></body></html>';
const out=new URL('../噜噜记账-界面预览.html',import.meta.url);await writeFile(out,html);console.log(`Built ${fileURLToPath(out)} (${Buffer.byteLength(html)} bytes, assets embedded)`);
