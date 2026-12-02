import {translations} from './site-translations.js';

// Keep the existing animation/player DOM alive when the language changes.
// The legacy controllers still write their source copy; translate those small
// updates without restarting a film or rebuilding any interactive element.
const storageKey='newmat-site-language';
const originals=new WeakMap();
const attributeOriginals=new WeakMap();
const ignored='script,style,noscript,svg,[data-locale-skip],#root';
const attributes=['aria-label','aria-description','alt','title','placeholder'];
const switches=[...document.querySelectorAll('[data-language]')];
// Verified counterpart pages on the company's product website.
const englishDestinations={
  'https://newmat.ai/zh/contact/':'https://newmat.ai/contact/',
  'https://newmat.ai/zh/engineering/':'https://newmat.ai/engineering/',
  'https://newmat.ai/zh/about/':'https://newmat.ai/about/',
  'https://newmat.ai/zh/solutions/':'https://newmat.ai/solutions/'
};
const localizedLinks=[...document.querySelectorAll('a[href]')]
  .filter(link=>englishDestinations[link.getAttribute('href')])
  .map(link=>({link,source:link.getAttribute('href')}));
let language='zh';
try{language=new URL(location.href).searchParams.get('lang')||localStorage.getItem(storageKey)||'zh';}catch{/* Storage may be disabled. */}
language=language==='en'?'en':'zh';

function translated(value){
  const key=value.trim();
  if(language!=='en'||!Object.hasOwn(translations,key))return value;
  return value.replace(key,translations[key]);
}
function translateText(node){
  if(!node.parentElement||node.parentElement.closest(ignored))return;
  const current=node.nodeValue;
  let record=originals.get(node);
  // A controller replaced this text since the last translation.
  if(!record||current!==record.output)record={source:current,output:current};
  const override=node.parentElement.dataset.en;
  let next=language==='en'&&override!==undefined?override:translated(record.source);
  // Some responsive layouts hide line breaks; retain a word boundary there.
  if(language==='en'&&node.nextSibling?.nodeName==='BR'&&!/\s$/.test(next))next+=' ';
  if(next!==current)node.nodeValue=next;
  record.output=next;originals.set(node,record);
}
function translateAttributes(element){
  if(element.closest(ignored))return;
  const records=attributeOriginals.get(element)||new Map();
  for(const name of attributes){
    if(!element.hasAttribute(name))continue;
    const current=element.getAttribute(name);
    let record=records.get(name);
    if(!record||current!==record.output)record={source:current,output:current};
    const next=translated(record.source);
    if(next!==current)element.setAttribute(name,next);
    record.output=next;records.set(name,record);
  }
  attributeOriginals.set(element,records);
}
function translateTree(root){
  if(root.nodeType===Node.TEXT_NODE){translateText(root);return;}
  if(root.nodeType!==Node.ELEMENT_NODE||root.closest(ignored))return;
  translateAttributes(root);
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{
    acceptNode(node){return node.nodeType===Node.ELEMENT_NODE&&node.matches(ignored)?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT;}
  });
  while(walker.nextNode()){
    const node=walker.currentNode;
    if(node.nodeType===Node.TEXT_NODE)translateText(node);else translateAttributes(node);
  }
}
const observer=new MutationObserver(records=>{
  observer.disconnect();
  for(const record of records){
    if(record.type==='characterData')translateText(record.target);
    else if(record.type==='attributes')translateAttributes(record.target);
    else for(const node of record.addedNodes)translateTree(node);
  }
  observe();
});
function observe(){observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attributes});}

// The hosting shell supplies a shorter Chinese title on first load.
const sourceTitle='优美特智能实验室 · 材料的下一种可能';
const description=document.querySelector('meta[name="description"]');
const sourceDescription=description?.content;
function syncTitle(){const title=translated(sourceTitle);if(document.title!==title)document.title=title;}
new MutationObserver(records=>{
  if(records.some(record=>record.target.nodeName==='TITLE'||record.target.parentElement?.nodeName==='TITLE'||[...record.addedNodes].some(node=>node.nodeName==='TITLE')))syncTitle();
}).observe(document.head,{subtree:true,childList:true,characterData:true});
function setLanguage(next,{remember=true}={}){
  language=next==='en'?'en':'zh';
  observer.disconnect();
  document.documentElement.lang=language==='en'?'en':'zh-CN';
  translateTree(document.body);
  syncTitle();
  if(description)description.content=translated(sourceDescription);
  for(const {link,source} of localizedLinks)link.setAttribute('href',language==='en'?englishDestinations[source]:source);
  for(const button of switches)button.setAttribute('aria-pressed',String(button.dataset.language===language));
  const switcher=document.querySelector('.language-switch');
  if(switcher)switcher.setAttribute('aria-label',language==='en'?'Website language':'网站语言');
  if(remember){
    try{localStorage.setItem(storageKey,language);}catch{/* The switch works without persistence. */}
    const url=new URL(location.href);url.searchParams.set('lang',language);
    history.replaceState(history.state,'',url);
  }
  observe();
  window.dispatchEvent(new CustomEvent('site:languagechange',{detail:{language}}));
}
for(const button of switches)button.addEventListener('click',()=>setLanguage(button.dataset.language));
window.addEventListener('popstate',()=>{
  const next=new URL(location.href).searchParams.get('lang');
  if(next==='en'||next==='zh')setLanguage(next,{remember:false});
});
setLanguage(language,{remember:false});
