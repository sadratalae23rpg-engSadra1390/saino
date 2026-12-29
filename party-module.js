import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import { getFirestore, doc, collection, query, where, getDoc, setDoc, updateDoc, deleteDoc, writeBatch, onSnapshot, arrayUnion, arrayRemove, deleteField } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
const firebaseConfig={apiKey:'AIzaSyD9P8wTN9bv6fEG0ob2mgvuNF_FvJ-x3BI',authDomain:'inquisitors.firebaseapp.com',projectId:'inquisitors',storageBucket:'inquisitors.firebasestorage.app',messagingSenderId:'538967926219',appId:'1:538967926219:web:020ab9808936f92ec6024e',measurementId:'G-Q291Q997JB'};
const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app);
const me=()=>auth.currentUser.uid,party=id=>doc(db,'parties',id);
const myName=async()=>((await getDoc(doc(db,'players',me()))).data()?.name)||'بازیکن';
const hash=async t=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)))].map(b=>b.toString(16).padStart(2,'0')).join('');
const list=(ref,cb)=>onSnapshot(ref,s=>cb(s.docs.map(d=>({id:d.id,...d.data()}))),e=>{console.error(e);say('خونده نشد.');});
const enter=async(id,extra)=>{const name=await myName();const b=writeBatch(db);extra?.(b);b.update(party(id),{members:arrayUnion(me()),['names.'+me()]:name});await b.commit();};
window.api={
  myName,
  watchParties:cb=>list(query(collection(db,'parties'),where('members','array-contains',me())),cb),
  watchInvites:cb=>list(collection(db,'players',me(),'invites'),cb),
  watchFriends:cb=>list(collection(db,'players',me(),'friends'),cb),
  watchParty:(id,cb)=>onSnapshot(party(id),s=>cb(s.data()||null),()=>cb(null)),
  watchBoard:(id,cb)=>onSnapshot(doc(db,'parties',id,'board','main'),s=>cb(s.exists()?s.data():null)),
  watchTokens:(id,cb)=>list(collection(db,'parties',id,'tokens'),cb),
  watchChat:(id,cb)=>onSnapshot(query(collection(db,'parties',id,'chat'),where('ts','>',0)),s=>{const arr=s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>a.ts-b.ts);cb(arr.slice(-80));}),
  async create(d,pass){const abc='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';const id=[...crypto.getRandomValues(new Uint8Array(6))].map(n=>abc[n%32]).join('');
    const b=writeBatch(db);b.set(party(id),{...d,dm:me(),members:[me()],names:{[me()]:await myName()}});b.set(doc(db,'parties',id,'secret','key'),{key:await hash(id+':'+pass)});await b.commit();return id;},
  async join(id,pass){const key=await hash(id+':'+pass);await enter(id,b=>b.set(doc(db,'parties',id,'joins',me()),{key}));},
  async accept(id){await enter(id);await deleteDoc(doc(db,'players',me(),'invites',id));},
  decline:id=>deleteDoc(doc(db,'players',me(),'invites',id)),
  async invite(id,friend,name){await setDoc(doc(db,'players',friend,'invites',id),{name,from:await myName()});},
  leave:id=>updateDoc(party(id),{members:arrayRemove(me()),['names.'+me()]:deleteField()}),
  remove:id=>deleteDoc(party(id)),
  async setBoard(id,data){await setDoc(doc(db,'parties',id,'board','main'),data,{merge:true});},
  async setToken(id,tokenId,data){await setDoc(doc(db,'parties',id,'tokens',tokenId),data,{merge:true});},
  async deleteToken(id,tokenId){await deleteDoc(doc(db,'parties',id,'tokens',tokenId));},
  async moveToken(id,tokenId,x,y){await updateDoc(doc(db,'parties',id,'tokens',tokenId),{x,y});},
  async sendChat(id,text){const name=await myName();const ref=doc(collection(db,'parties',id,'chat'));await setDoc(ref,{uid:me(),name,text,ts:Date.now()});},
  async getAvatar(uid){const snap=await getDoc(doc(db,'avatars',uid));return snap.exists()?(snap.data().photo||''):'';}
};
onAuthStateChanged(auth,u=>{user=u;route();});
