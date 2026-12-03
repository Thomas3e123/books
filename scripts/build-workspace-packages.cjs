'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const root = path.resolve(__dirname, '..');
const site = path.join(root, 'site');
const packageDir = path.join(site, 'assets/free-resources/packages/current');
const buildDate = '2026-12-01';
const workspaceRelease = '1.0';
const systems = ['GRV-R','GRV-P','GRV-I','GRV-RC','GRV-G','GRV-M','GRV-IV','GRV-SF','GRV-F','GRV-C','GRV-FS','GRV-T','GRV-LP','GRV-HR','GRV-FM'];

const systemNames = {
  'GRV-R':'Guest Relationship & Retention',
  'GRV-P':'Restaurant Performance & Profitability',
  'GRV-I':'Standards & Intelligence Center',
  'GRV-RC':'Risk & Continuity',
  'GRV-G':'Growth & Sales Building',
  'GRV-M':'Manager Development',
  'GRV-IV':'Implementation & Verification',
  'GRV-SF':'Sales Intelligence & Forecasting',
  'GRV-F':'Food Cost, Inventory & Purchasing',
  'GRV-C':'Labor & Workforce Control',
  'GRV-FS':'Food Safety & Sanitation',
  'GRV-T':'Employee Training & Certification',
  'GRV-LP':'Cash Controls & Loss Prevention',
  'GRV-HR':'Hiring, Retention & Employee Relations',
  'GRV-FM':'Facilities & Maintenance'
};
const systemBoundaries = {
  'GRV-R':'Guest names, contact information, consent, and suppression remain in the restaurant’s approved CRM. Use reference IDs here; do not store unnecessary personal details.',
  'GRV-P':'POS, payroll, inventory, accounting, tax, and other source systems remain authoritative.',
  'GRV-I':'A source summary is not qualified legal, regulatory, safety, privacy, or technical approval. Keep controlled documents in the approved repository.',
  'GRV-RC':'This workspace does not replace emergency response or an approved emergency procedure. Use the restaurant’s approved response plan and emergency services when needed.',
  'GRV-G':'Confirm guest permission, claims, capacity, and approvals before outreach or a promise. Individual guest contact and permission records belong in GRV-R.',
  'GRV-M':'Keep medical, investigation, and confidential personnel records in the approved restricted HR system.',
  'GRV-IV':'A recorded recommendation does not approve itself. Decisions remain with the authority named in the approved charter.',
  'GRV-SF':'Forecasts are estimates, not actuals or guarantees. Link inputs and revisions to dated source reports.',
  'GRV-F':'Use restaurant-approved targets and supplier rules. GRV-F does not replace accounting, invoice, POS, or food-safety source records.',
  'GRV-C':'Payroll and scheduling systems remain authoritative. Use approved local policy and qualified review for employment and labor requirements.',
  'GRV-FS':'No safety limits are prefilled. Use the current locally adopted authority and qualified food-safety owner.',
  'GRV-T':'Keep employee personnel files in the approved system. Sign-offs must reference the current approved standard and qualified trainer.',
  'GRV-LP':'Never store safe combinations, PINs, banking credentials, or security codes. Use neutral evidence and authorized review.',
  'GRV-HR':'Keep applications, protected information, medical data, and confidential case detail in approved restricted HR records.',
  'GRV-FM':'Use restaurant-approved maintenance frequencies, permits, warranties, and service instructions. Keep required inspection records in their authoritative location.'
};

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n=0; n<256; n++) {
    let c=n;
    for (let k=0; k<8; k++) c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1);
    t[n]=c>>>0;
  }
  return t;
})();
function crc32(buf) {
  let c=0xffffffff;
  for (const b of buf) c=crcTable[(c^b)&255]^(c>>>8);
  return (c^0xffffffff)>>>0;
}
function findEocd(buf) {
  const min=Math.max(0,buf.length-65557);
  for (let i=buf.length-22; i>=min; i--) if (buf.readUInt32LE(i)===0x06054b50) return i;
  throw new Error('ZIP end record was not found.');
}
function dosNow() {
  const d=new Date();
  const year=Math.max(1980,d.getFullYear());
  return {time:(d.getHours()<<11)|(d.getMinutes()<<5)|(Math.floor(d.getSeconds()/2)),date:((year-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate()};
}
function makeLocal(name,data,offset) {
  const nameBuf=Buffer.from(name,'utf8'), packed=zlib.deflateRawSync(data,{level:9}), crc=crc32(data), dt=dosNow();
  if (nameBuf.length>65535 || packed.length>0xffffffff || data.length>0xffffffff || offset>0xffffffff) throw new Error('ZIP64 is not supported for a workspace entry.');
  const h=Buffer.alloc(30+nameBuf.length);
  h.writeUInt32LE(0x04034b50,0); h.writeUInt16LE(20,4); h.writeUInt16LE(0x0800,6);
  h.writeUInt16LE(8,8); h.writeUInt16LE(dt.time,10); h.writeUInt16LE(dt.date,12);
  h.writeUInt32LE(crc,14); h.writeUInt32LE(packed.length,18); h.writeUInt32LE(data.length,22);
  h.writeUInt16LE(nameBuf.length,26); h.writeUInt16LE(0,28); nameBuf.copy(h,30);
  const c=Buffer.alloc(46+nameBuf.length);
  c.writeUInt32LE(0x02014b50,0); c.writeUInt16LE(0x0314,4); c.writeUInt16LE(20,6);
  c.writeUInt16LE(0x0800,8); c.writeUInt16LE(8,10); c.writeUInt16LE(dt.time,12); c.writeUInt16LE(dt.date,14);
  c.writeUInt32LE(crc,16); c.writeUInt32LE(packed.length,20); c.writeUInt32LE(data.length,24);
  c.writeUInt16LE(nameBuf.length,28); c.writeUInt16LE(0,30); c.writeUInt16LE(0,32);
  c.writeUInt16LE(0,34); c.writeUInt16LE(0,36); c.writeUInt32LE((0o100644<<16)>>>0,38);
  c.writeUInt32LE(offset,42); nameBuf.copy(c,46);
  return {local:Buffer.concat([h,packed]),central:c};
}
function appendFiles(zip,files) {
  const end=findEocd(zip);
  const disk=zip.readUInt16LE(end+4), cdDisk=zip.readUInt16LE(end+6);
  const diskCount=zip.readUInt16LE(end+8), count=zip.readUInt16LE(end+10);
  const cdSize=zip.readUInt32LE(end+12), cdOffset=zip.readUInt32LE(end+16), commentLen=zip.readUInt16LE(end+20);
  if (disk||cdDisk||diskCount!==count||count===0xffff||cdSize===0xffffffff||cdOffset===0xffffffff) throw new Error('Unsupported multi-disk or ZIP64 archive.');
  if (cdOffset+cdSize>end) throw new Error('Invalid ZIP central directory.');
  const oldEntries=[]; const existing=new Set(); let p=cdOffset;
  for (let i=0;i<count;i++) {
    if (zip.readUInt32LE(p)!==0x02014b50) throw new Error('Invalid ZIP central directory entry.');
    const nl=zip.readUInt16LE(p+28), el=zip.readUInt16LE(p+30), cl=zip.readUInt16LE(p+32);
    const len=46+nl+el+cl; const entry=zip.subarray(p,p+len);
    oldEntries.push(entry); existing.add(zip.toString('utf8',p+46,p+46+nl)); p+=len;
  }
  const additions=files.filter(f=>!existing.has(f.name));
  if (!additions.length) return {zip,added:0};
  const localParts=[]; const centralParts=[]; let localOffset=cdOffset;
  for (const f of additions) {
    const item=makeLocal(f.name,Buffer.from(f.content,'utf8'),localOffset);
    localParts.push(item.local); centralParts.push(item.central);
    localOffset+=item.local.length;
  }
  const localArea=Buffer.concat(localParts), central=Buffer.concat([...oldEntries,...centralParts]);
  const centralOffset=cdOffset+localArea.length;
  if (central.length>0xffffffff||centralOffset>0xffffffff||count+additions.length>65535) throw new Error('ZIP64 archive output would be required.');
  const oldComment=zip.subarray(end+22,end+22+commentLen);
  const eocd=Buffer.alloc(22+oldComment.length);
  eocd.writeUInt32LE(0x06054b50,0); eocd.writeUInt16LE(0,4); eocd.writeUInt16LE(0,6);
  eocd.writeUInt16LE(count+additions.length,8); eocd.writeUInt16LE(count+additions.length,10);
  eocd.writeUInt32LE(central.length,12); eocd.writeUInt32LE(centralOffset,16); eocd.writeUInt16LE(oldComment.length,20);
  oldComment.copy(eocd,22);
  return {zip:Buffer.concat([zip.subarray(0,cdOffset),localArea,central,eocd]),added:additions.length};
}
function standaloneHtml(systemId) {
  const isFm=systemId==='GRV-FM';
  const pagePath=isFm?'grv-fm-pm-house/index.html':`system-workspaces/${systemId.toLowerCase()}/index.html`;
  const sourcePath=isFm?'assets/system-previews/grv-fm-offline-workspace.html':pagePath;
  const file=path.join(site,sourcePath);
  let html=fs.readFileSync(file,'utf8');
  const handoff=fs.readFileSync(path.join(site,'system-workspaces/handoff-center.js'),'utf8');
  const handoffBlock='<script data-handoff-center>'+handoff+'</script>';
  if (!isFm && systemId!=='GRV-F') {
    const engine=fs.readFileSync(path.join(site,'system-workspaces/workspace-engine.js'),'utf8');
    const engineJson=JSON.stringify(engine).replace(/<\/script/gi,'<\\/script');
    const embedded='<script id="offline-engine" type="application/json">'+engineJson+'</script><script>new Function(JSON.parse(document.getElementById("offline-engine").textContent))()</script>';
    const before=html;
    html=html.replace(/<script src="[^"]*workspace-engine\.js" data-workspace-engine><\/script>/,handoffBlock+embedded);
    if (html===before) throw new Error('Could not embed offline engine for '+systemId);
  } else {
    // GRV-FM's preview already carries the full, current handoff script. Other
    // offline pages keep an empty placeholder that must be filled at build time.
    const alreadyEmbedded=html.includes('data-handoff-center')&&
      html.includes('gravity_workspace_handoff_queue_v1');
    if(!alreadyEmbedded){
      const before=html;
      html=html.replace(/<script[^>]*data-handoff-center[^>]*><\/script>/,handoffBlock);
      if(html===before)throw new Error('Could not embed handoff tool for '+systemId);
    }
  }
  return html;
}
function quickStart(systemId,onlineUrl) {
  return `THE GRAVITY SYSTEM — ${systemId} ONLINE WORKSPACE COMPANION
Workspace release: ${workspaceRelease}
Built: ${buildDate}

OPEN THE OFFLINE WORKSPACE
Open "Offline Workspace.html" in a current desktop browser. The manual, forms library, and complete system pack remain available from the online workspace when connected.

SAVE AND MOVE WORK
Records are saved by this workspace in the browser on this device. They are not uploaded or synced automatically. Export a JSON backup before switching devices or clearing browser data. Restore only into the matching system workspace; the app checks the system identity and displays a confirmation before replacing local records. Keep a separate backup copy.\n\nCONNECT WORKSPACES WHEN NEEDED\nUse the handoff center to send a short, separate work item to another workspace. Online workspaces in the same browser and on the same site can see the target inbox through browser storage. For offline use or another device, export the handoff JSON and import it in the receiving workspace; the receiver can export a status response for the sender to import. Handoffs do not merge into operational records. Share only a safe summary and permitted reference; do not include guest contact details, protected employee information, credentials, security codes, or bank details.

ONLINE WORKSPACE
${onlineUrl}

SYSTEM
${systemId} — ${systemNames[systemId]}

SYSTEM BOUNDARY
${systemBoundaries[systemId]}

SOURCE PACK
Use the official manual, forms, and complete ZIP for full instructions, current local standards, and authoritative records. This workspace companion does not replace POS, payroll, accounting, supplier, HR, food-safety, legal, or other source systems.
`;
}
function versionNote(systemId,zipName) {
  return `GRAVITY ONLINE WORKSPACE COMPANION
System ID: ${systemId}
System name: ${systemNames[systemId]}
Workspace release: ${workspaceRelease}
Build date: ${buildDate}
System-pack source: ${zipName}
Backup rule: Export and restore within the matching system ID only.
Storage: Browser-local; no automatic sync between devices or systems.
`;
}
function addPackage(systemId) {
  const zipName=fs.readdirSync(packageDir).find(n=>n.startsWith(systemId+'_SYSTEM_RELEASE_')&&n.endsWith('.zip'));
  if (!zipName) throw new Error('Missing official ZIP for '+systemId);
  const zipPath=path.join(packageDir,zipName);
  const onlineUrl=systemId==='GRV-FM'?'https://gravityleadershipsystem.com/system-workspaces/':`https://gravityleadershipsystem.com/system-workspaces/${systemId.toLowerCase()}/`;
  const files=[
    {name:'Online Workspace/Offline Workspace.html',content:standaloneHtml(systemId)},
    {name:'Online Workspace/Workspace Quick Start.txt',content:quickStart(systemId,onlineUrl)},
    {name:'Online Workspace/Workspace Version.txt',content:versionNote(systemId,zipName)}
  ];
  const result=appendFiles(fs.readFileSync(zipPath),files);
  if (result.added) {
    const tmp=zipPath+'.workspace.tmp';
    fs.writeFileSync(tmp,result.zip);
    fs.renameSync(tmp,zipPath);
    console.log('Added '+result.added+' workspace companion files to '+zipName);
  } else console.log('Workspace companions already present in '+zipName);
}
for (const id of systems) addPackage(id);
fs.writeFileSync(path.join(site,'assets/system-previews/grv-fm-offline-workspace.html'),standaloneHtml('GRV-FM'));
