export class BodyTooLarge extends Error {}
export async function readLimitedJson(request:Request,limit=4096):Promise<unknown>{
 if(Number(request.headers.get('content-length')??0)>limit)throw new BodyTooLarge();
 if(!request.body)throw Error('Empty body');
 const reader=request.body.getReader();const parts:Uint8Array[]=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw new BodyTooLarge();}parts.push(value);}}
 finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}
 return JSON.parse(new TextDecoder().decode(bytes));
}
