export const luluPools = {
  'home-personal':['home','profile','summer','fan'],
  'home-shared':['shared','together','umbrella'],
  entries:['entries','calm','home'],
  budgets:['budget','gold','profile'],
  split:['settle','home','fan'],
  settings:['profile','summer','home'],
  empty:['empty','sunny','leaf'],
  happy:['happy','login','profile'],
  login:['login','profile','home']
};

// Pick once for a visit, not on every render or sync. Persist only an image name.
export function createLuluPicker({storage=null,random=n=>crypto.getRandomValues(new Uint32Array(1))[0]%n}={}){
  const visits=new Map(),lastSeen=new Map();
  return {
    pick(context){
      if(visits.has(context))return visits.get(context);
      const pool=luluPools[context]||luluPools['home-personal'];
      const key='lulu-mascot-v1:'+context;let previous=lastSeen.get(context);
      try{previous=storage?.getItem(key)||previous;}catch{}
      const options=pool.filter(name=>name!==previous);
      const chosen=(options.length?options:pool)[random(options.length||pool.length)];
      visits.set(context,chosen);
      lastSeen.set(context,chosen);
      try{storage?.setItem(key,chosen);}catch{}
      return chosen;
    },
    reset(prefix){for(const key of visits.keys())if(key===prefix||key.startsWith(prefix+'-'))visits.delete(key);},
    clear(){visits.clear();}
  };
}
