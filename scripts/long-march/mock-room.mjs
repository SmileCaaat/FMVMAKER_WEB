// Only served in the isolated Playwright test, in place of the remote DB.
// Two tabs share a fresh origin store. Emulate duplicate watch/poll deliveries.
export const isCloudbaseConfigured=()=>true;
export const ensureCloudbaseAuth=async()=>{};
const read=name=>JSON.parse(localStorage.getItem('mock.'+name)||'{}');
const channel=new BroadcastChannel('classroom-test');
const watchers=new Set();
function emit({table,doc}) {
  for(const fn of watchers) fn(table,doc);
}
channel.onmessage=e=>emit(e.data);
function write(table,id,value) {
  const doc={...value,_id:id};
  localStorage.setItem('mock.'+table,JSON.stringify({...read(table),[id]:doc}));
  const event={table,doc};
  emit(event);
  channel.postMessage(event);
  channel.postMessage(event);
}
function collection(table,filters={},offset=0,count=100,id=null) {
  const fits=d=>(!id||d._id===id)&&Object.keys(filters).every(k=>filters[k]===d[k]);
  const rows=()=>Object.values(read(table)).filter(fits).slice(offset,offset+count);
  return {
    where:q=>collection(table,q,offset,count,id),
    limit:n=>collection(table,filters,offset,n,id),
    skip:n=>collection(table,filters,n,count,id),
    doc:name=>collection(table,filters,offset,count,name),
    async get(){return {data:rows()};},
    async set(doc){write(table,id,doc);},
    async update(doc){
      const old=read(table)[id],next={...old};
      for(const [field,value] of Object.entries(doc)){
        if(value?.[replace])next[field]=value.data;
        else {
          if(old[field]===null&&value&&typeof value==='object'&&!Array.isArray(value))
            throw Error('Cannot write nested fields of null: '+field);
          next[field]=value;
        }
      }
      write(table,id,next);
    },
    async add(doc){write(table,crypto.randomUUID(),doc);},
    watch({onChange}) {
      const onRow=(t,d)=>{
        if(t===table&&fits(d))onChange({docs:[d],docChanges:[{dataType:'add',doc:d,docId:d._id}]});
      };
      for(const d of rows())onRow(table,d);
      watchers.add(onRow);
      return {close(){watchers.delete(onRow);}};
    },
  };
}
const replace=Symbol('replace');
export const getCloudbaseDb=()=>({collection,command:{set:data=>({[replace]:true,data})}});
