import {categories} from './domain.js';
export const defaultCategoryIcons={'吃饭':'🍜','饮品':'🥤','购物':'🛍️','日用品':'🧺','交通':'🚇','娱乐':'🎬','旅行':'🧳','住房':'🏡','其他':'🌿','钱包转账':'↔'};
export const categoryEmojis=['🥤','🛍️','🌱','🌿','🍜','🍚','🥐','🍔','🍕','🍣','🥗','🍰','🍎','🧋','☕','🍵','🍷','🛒','🧺','🧴','🧹','🏡','💡','💧','📱','💻','📚','✏️','🎓','🚇','🚌','🚕','🚗','⛽','✈️','🧳','🏨','🎬','🎮','🎵','🎨','🎁','💐','❤️','🐱','🐶','🐾','🏋️','🏃','🧘','🏥','💊','🦷','💇','👕','👟','💄','💍','🔧','💼','💳','📦','🔁','⭐'];
export function categoryItems(records=[],userId,scope='personal',{includeArchived=false,usage=[]}={}){
 const map=new Map(categories.map(name=>[name.toLowerCase(),{name,emoji:defaultCategoryIcons[name],owner_key:'shared',builtin:true,archived:false}]));
 for(const owner of scope==='personal'?['shared',userId]:['shared']){
  for(const item of records)if(item.owner_key===owner){const key=item.name.toLowerCase(),previous=map.get(key);map.set(key,{...item,builtin:categories.includes(item.name),archived:item.archived==null?Boolean(previous?.archived):Boolean(item.archived)});}
 }
 const recent=new Map();for(const item of usage){const key=item.name.toLowerCase();recent.set(key,Math.max(recent.get(key)||0,Number(item.last_used)||0));}
 return [...map.values()].filter(c=>includeArchived||!c.archived).sort((a,b)=>(recent.get(b.name.toLowerCase())||0)-(recent.get(a.name.toLowerCase())||0));
}
