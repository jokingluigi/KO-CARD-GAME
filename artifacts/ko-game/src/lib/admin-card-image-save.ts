const base=`${import.meta.env.BASE_URL.replace(/\/$/,'')}/api/admin`;
/** 이미지 외에 편집 중인 값은 전송하지 않는다. */
export async function saveAdminCardImage<T>(id:string,version:number,imageAssetId:string|null,imageUploadToken:string|null,onUnauthorized:()=>void):Promise<T>{
 const response=await fetch(`${base}/cards/${encodeURIComponent(id)}/image`,{method:'PATCH',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({version,imageAssetId,imageUploadToken})});
 if(response.status===401)onUnauthorized();
 const body=await response.json().catch(()=>({})) as {card?:T;message?:string};
 if(!response.ok||!body.card)throw Error(body.message??'이미지를 카드에 저장하지 못했습니다. 다시 시도해 주세요.');
 return body.card;
}
