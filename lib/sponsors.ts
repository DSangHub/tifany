export const cats=['groceries','dining','retail','travel','home-garden','entertainment','local-services'] as const;
export type Category=typeof cats[number];
export const names:Record<Category,string>={groceries:'Groceries',dining:'Dining & takeout',retail:'Retail & shopping',travel:'Travel','home-garden':'Home & garden',entertainment:'Entertainment','local-services':'Local services'};
export const today=()=>new Date().toISOString().slice(0,10);
export function safeLink(s:string){try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.hostname.includes('.')&&!u.hostname.endsWith('.local')&&!/^\d+(?:\.\d+){3}$/.test(u.hostname)&&u.href.length<=500?u.href:null}catch{return null}}
export function sameHost(a:string,b:string){const x=safeLink(a),y=safeLink(b);if(!x||!y)return false;const h=(s:string)=>new URL(s).hostname.replace(/^www\./,'');return h(x)===h(y)||h(y).endsWith('.'+h(x))}
export function validDate(s:string){const t=Date.parse(s+'T00:00:00Z'),d=Date.parse(today()+'T00:00:00Z');return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s&&t>=d&&t<=d+180*86400000}
