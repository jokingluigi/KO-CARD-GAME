import type {Request,Response} from 'express';

type CardImageRow={id:string;version:number;imageAssetId:string|null};
type ImageValues={imageAssetId:string|null;imageUrl:string|null};
type Dependencies<T extends CardImageRow>={
 authorize:(request:Request,response:Response)=>boolean;
 read:(id:string)=>Promise<T|undefined>;
 verify:(assetId:string,token:string|null)=>Promise<boolean>;
 imageUrl:(assetId:string)=>string;
 update:(id:string,version:number,values:ImageValues)=>Promise<T|undefined>;
 cleanup:(assetId:string)=>Promise<void>;
};

/** 그림만 저장한다. 작성 중인 효과·수치·공개 상태는 이 요청으로 바뀌지 않는다. */
export function createAdminCardImageSave<T extends CardImageRow>(deps:Dependencies<T>){
 return async(request:Request,response:Response):Promise<void>=>{
  if(!deps.authorize(request,response))return;
  const body=request.body,id=request.params.id;
  if(typeof id!=='string'||!body||typeof body!=='object'||Array.isArray(body)
   ||Object.keys(body).some(key=>!['version','imageAssetId','imageUploadToken'].includes(key))
   ||!Number.isSafeInteger(body.version)||body.version<1
   ||!(body.imageAssetId===null||typeof body.imageAssetId==='string'&&body.imageAssetId.startsWith('/objects/uploads/card-images/'))
   ||!(body.imageUploadToken===null||typeof body.imageUploadToken==='string')){
   response.status(400).json({message:'이미지 저장 정보를 확인해 주세요.'});return;
  }
  const existing=await deps.read(id);
  if(!existing){response.status(404).json({message:'카드를 찾을 수 없습니다.'});return;}
  if(existing.version!==body.version){response.status(409).json({message:'다른 곳에서 카드를 수정했습니다. 변경 내용을 보관한 뒤 카드를 다시 열어 주세요.'});return;}
  if(body.imageAssetId&&body.imageAssetId!==existing.imageAssetId&&!await deps.verify(body.imageAssetId,body.imageUploadToken)){
   response.status(400).json({message:'검증된 이미지 업로드 정보가 필요합니다.'});return;
  }
  const card=await deps.update(id,body.version,{imageAssetId:body.imageAssetId,imageUrl:body.imageAssetId?deps.imageUrl(body.imageAssetId):null});
  if(!card){response.status(409).json({message:'저장 중 카드가 변경되었습니다. 변경 내용을 보관한 뒤 카드를 다시 열어 주세요.'});return;}
  if(existing.imageAssetId&&existing.imageAssetId!==card.imageAssetId)await deps.cleanup(existing.imageAssetId);
  response.json({card});
 };
}
