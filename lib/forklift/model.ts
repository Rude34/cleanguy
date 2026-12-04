export const shiftTypes={morning:{label:'Sabah',start:'08:00',end:'16:00',count:2},evening:{label:'Akşam',start:'16:00',end:'00:00',count:2},night:{label:'Gece',start:'00:00',end:'08:00',count:1}} as const;
export type Shift=keyof typeof shiftTypes;
export const shifts=Object.keys(shiftTypes) as Shift[];
export type Employee={id:string;name:string;active:boolean};
export type Week={week:string;status:'draft'|'approved';partial:boolean;assignments:Record<Shift,string[]>;note:string;stale:boolean};
export type Leave={id:string;employeeId:string;date:string;reason:string;manual:boolean};
export type Weekend={id:string;week:string;date:string;shift:Shift;employeeId:string};
export type Overtime={id:string;employeeId:string;date:string;start:string;end:string;reason:string;note:string;status:'pending'|'approved'|'rejected'};
export type Settings={minRestHours:number;maxWeeklyHours:number|null;weekendMinimum:Record<Shift,number>;saturdayLeaves:number;sundayLeaves:number};
export type State={revision:number;employees:Employee[];weeks:Week[];leaves:Leave[];weekends:Weekend[];overtime:Overtime[];settings:Settings};
export type Audit={id:string;createdAt:string;actor:string;action:string;reason:string;before:unknown;after:unknown};
export const defaultSettings:Settings={minRestHours:11,maxWeeklyHours:null,weekendMinimum:{morning:1,evening:1,night:1},saturdayLeaves:2,sundayLeaves:2};
export function addDays(date:string,days:number){const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
export function monday(date:string){const day=new Date(date+'T00:00:00Z').getUTCDay();return addDays(date,-((day+6)%7));}
export function today(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
export function validDate(value:unknown):value is string{return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value&&value>='2000-01-01'&&value<='2100-12-31';}
export function instant(date:string,time:string){return Date.parse(`${date}T${time}:00+03:00`);}
export function interval(date:string,start:string,end:string){const a=instant(date,start);let b=instant(date,end);if(b<=a)b+=86400000;return {start:a,end:b};}
export function hours(o:Pick<Overtime,'date'|'start'|'end'>){const t=interval(o.date,o.start,o.end);return (t.end-t.start)/3600000;}
export function seedState():State{
 const employees=['Oktay Güvercin','İskender Yüksel','Gökmen Demir','Hasan Sert','Abdulkerim Toprak'].map((name,i)=>({id:`operator-${i+1}`,name,active:true}));
 const w=(week:string,night:string):Week=>({week,status:'approved',partial:true,assignments:{morning:[],evening:[],night:[night]},note:'Yalnız gece vardiyası biliniyor. Diğer vardiyalar bilinmiyor.',stale:false});
 return {revision:0,employees,weeks:[w('2026-11-23','operator-1'),w('2026-11-30','operator-3'),{week:'2026-12-07',status:'approved',partial:false,assignments:{morning:['operator-1','operator-2'],evening:['operator-3','operator-4'],night:['operator-5']},note:'Kullanıcı tarafından verilen başlangıç planı.',stale:false}],leaves:[],weekends:[],overtime:[],settings:structuredClone(defaultSettings)};
}
