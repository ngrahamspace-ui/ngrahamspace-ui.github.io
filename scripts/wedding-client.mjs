export function createClient(config=globalThis.WEDDING_CONFIG||{}) {
    const managed=!!config.managedApi;
    const local=!!config.previewApi && ['localhost','127.0.0.1'].includes(globalThis.location?.hostname);
    const ready=managed||local||!!(config.supabaseUrl&&config.publishableKey);
    const base=config.supabaseUrl?.replace(/\/$/,'');
    const endpoint=managed?config.managedApi:local?config.previewApi:`${base}/functions/v1/wedding-api`;
    let session=null;
    const parse=async response=>{let data;try{data=await response.json();}catch{throw Error('The service did not return a valid response. Please try again.');}if(!response.ok)throw Object.assign(new Error(data.error_description||data.msg||data.error||'Unable to connect.'),{status:response.status,conflict:data.conflict});return data;};
    async function auth(path,body,accessToken){return parse(await fetch(`${base}/auth/v1/${path}`,{method:'POST',headers:{apikey:config.publishableKey,'Content-Type':'application/json',...(accessToken?{Authorization:`Bearer ${accessToken}`}:{})},body:JSON.stringify(body)}));}
    function remember(value){session=value?{...value,expiresAt:Date.now()+value.expires_in*1000}:null;try{if(value)sessionStorage.setItem('wedding-admin-refresh',value.refresh_token);else sessionStorage.removeItem('wedding-admin-refresh');}catch{/* Session still works in memory. */}}
    async function refresh(){if(local)return;let refreshToken=session?.refresh_token;try{refreshToken ||= sessionStorage.getItem('wedding-admin-refresh');}catch{}if(!refreshToken)throw Error('Please sign in.');remember(await auth('token?grant_type=refresh_token',{refresh_token:refreshToken}));}
    if(managed)return {ready,local:false,async login(){location.assign(config.managedAdminUrl||new URL('/admin/',endpoint).href);},async restore(){return false;},async logout(){},async request(action,data={}){if(action.startsWith('admin-'))throw Error('Open the private wedding workspace to manage guests.');return parse(await fetch(endpoint,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data})}));}};
    return {ready,local,
        async login(email,password){if(!ready)throw Error('The private backend has not been connected yet.');if(local)return;remember(await auth('token?grant_type=password',{email,password}));},
        async restore(){if(local)return true;try{await refresh();return true;}catch{remember(null);return false;}},
        async logout(){if(session?.access_token)try{await auth('logout',{},session.access_token);}finally{remember(null);}else remember(null);},
        async request(action,data={}){
            if(!ready)throw Error('The private backend has not been connected yet.');
            const admin=action.startsWith('admin-');if(admin&&!local&&(!session||Date.now()>session.expiresAt-60000))await refresh();
            return parse(await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',...(local&&admin?{'X-Wedding-Admin':'1'}:{}),...(!local?{apikey:config.publishableKey}:{}),...(admin&&!local?{Authorization:`Bearer ${session.access_token}`}:{})},body:JSON.stringify({action,...data})}));
        }
    };
}
