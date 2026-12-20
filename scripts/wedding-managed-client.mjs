// The hosted workspace uses platform sign-in; no database credentials reach the browser.
export function createClient(config=globalThis.WEDDING_CONFIG||{}) {
    const endpoint=config.managedApi||'/api';
    const parse=async response=>{let data;try{data=await response.json();}catch{throw Error('Unable to connect to the wedding workspace. Please try again.');}if(!response.ok)throw Object.assign(Error(data.error||'Unable to connect.'),{status:response.status,conflict:data.conflict});return data;};
    return {ready:true,local:false,managed:true,
        async login(){globalThis.location.assign('/signin-with-chatgpt?return_to=%2Fadmin%2F');},
        async restore(){return true;},
        async logout(){globalThis.location.assign('/signout-with-chatgpt?return_to=%2Fadmin%2F');},
        async request(action,data={}){return parse(await fetch(endpoint,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data})}));}
    };
}
