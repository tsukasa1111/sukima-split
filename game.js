'use strict';
const $ = id => document.getElementById(id);
const yen = n => n.toLocaleString('ja-JP') + '円';
let removed, report;
const rows = () => [...$('people').children];

function amountOf(text) {
  text = text.normalize('NFKC').trim();
  if (!text) return 0;
  const terms = text.split('+').map(part=>part.trim());
  if (terms.some(t=>! /^(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)$/.test(t))) return null;
  const value = terms.reduce((sum,term)=>sum + Number(term.replaceAll(',','')),0);
  return Number.isSafeInteger(value) && value<=999999999 ? value : null;
}

// Split the total in whole yen. Only the first 'remainder' participants pay one extra yen.
function settle(paid) {
  const total = paid.reduce((x,y)=>x+y,0);
  const base = Math.floor(total / paid.length);
  const remainder = total % paid.length;
  const shares = paid.map((_,i)=>base + (i<remainder ? 1 : 0));
  const diffs = paid.map((amount,i)=>({i,amount:amount-shares[i]}));
  const debts = diffs.filter(d=>d.amount<0).sort((a,b)=>a.amount-b.amount);
  const credits = diffs.filter(d=>d.amount>0).sort((a,b)=>b.amount-a.amount);
  const transfers = [];
  let from = 0, to = 0;
  while (from<debts.length && to<credits.length) {
    const a = debts[from], b = credits[to];
    const amount = Math.min(-a.amount,b.amount);
    transfers.push({from:a.i,to:b.i,amount});
    a.amount += amount;
    b.amount -= amount;
    if (!a.amount) from++;
    if (!b.amount) to++;
  }
  return {total,base,remainder,shares,transfers};
}

function addPerson(name='',value='') {
  const row = document.createElement('div');
  row.className = 'person';
  row.innerHTML = '<input class="name" maxlength="14" autocomplete="off">' +
    '<div class="amount"><input type="text" inputmode="numeric" maxlength="150" placeholder="0" autocomplete="off">円' +
    '<button type="button" class="plus">＋</button></div><button type="button" class="remove">×</button>';
  const [who,amount] = row.querySelectorAll('input');
  who.value = name;
  amount.value = value;
  row.querySelector('.plus').onclick = () => {
    if (amount.value.trim() && !/[+＋]\s*$/.test(amount.value)) {
      amount.value += '+';
      recalc();
    }
    amount.focus();
    amount.setSelectionRange(amount.value.length,amount.value.length);
  };
  row.querySelector('.remove').onclick = () => {
    if (rows().length<=2) return;
    removed = {row,index:rows().indexOf(row)};
    row.remove();
    recalc();
  };
  $('people').append(row);
  return who;
}

function recalc() {
  const people = rows();
  $('status').textContent = '';
  $('manual').hidden = true;
  $('add').disabled = people.length>=26;
  $('undo').hidden = !removed || people.length>=26;
  $('count').textContent = people.length + '人分';
  const names=[],paid=[];
  let message = '';
  people.forEach((row,i)=>{
    const [who,amount] = row.querySelectorAll('input');
    who.placeholder = String.fromCharCode(65+i)+'さん';
    const name = who.value.trim() || who.placeholder;
    who.setAttribute('aria-label',(i+1)+'人目の名前');
    amount.setAttribute('aria-label',(i+1)+'人目の支払額');
    const remove = row.querySelector('.remove');
    remove.disabled = people.length<=2;
    remove.setAttribute('aria-label',name+'を削除');
    row.querySelector('.plus').setAttribute('aria-label',name+'の支払いを足す');
    const value = amountOf(amount.value);
    const duplicate = names.includes(name);
    who.setAttribute('aria-invalid',duplicate);
    amount.setAttribute('aria-invalid',value===null);
    if (duplicate) message ||= '同じ名前があります。区別できる名前を付けてください。';
    if (value===null) message ||= name + 'の金額は0〜999,999,999円の整数で入力してください（例 1200+300）。';
    names.push(name);
    paid.push(value);
  });
  $('sample').hidden = people.some(p=>[...p.querySelectorAll('input')].some(input=>input.value)) || removed || people.length!==3;
  $('payments').replaceChildren();
  document.querySelector('tbody').replaceChildren();
  document.querySelector('details').hidden = true;
  $('error').textContent = message;
  $('total').textContent = '—';
  $('perperson').textContent = '';
  $('share').disabled = true;
  report = '';
  function empty(text) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = text;
    $('payments').append(li);
  }
  if (message) {
    empty('入力内容を確認してください。');
    return;
  }
  const {total,remainder,base,shares,transfers} = settle(paid);
  $('total').textContent = total.toLocaleString('ja-JP');
  $('total').parentElement.classList.toggle('long',total>=10000000);
  if (!total) {
    empty('支払額を入れると、精算方法がここに表示されます。');
    return;
  }
  const terms = remainder ? '1人あたり ' + yen(base) + '（上から' + remainder + '人は＋1円）' : '1人あたり ' + yen(base);
  $('perperson').textContent = terms;
  const lines = ['旅のわりかん　' + people.length + '人・合計' + yen(total),terms,'','【精算方法】'];
  if (!transfers.length) {
    empty('すでに均等です。精算は不要です。');
    lines.push('精算は不要です。');
  }
  transfers.forEach(({from,to,amount})=>{
    const li = document.createElement('li');
    const payer = document.createElement('span');
    const receiver = document.createElement('span');
    const sum = document.createElement('b');
    payer.textContent = names[from];
    receiver.textContent = names[to];
    sum.textContent = yen(amount);
    li.append(payer,' → ',receiver,sum);
    $('payments').append(li);
    lines.push(names[from] + ' → ' + names[to] + '　' + yen(amount));
  });
  lines.push('','【支払済み / 負担額】');
  document.querySelector('details').hidden = false;
  names.forEach((name,i)=>{
    const tr = document.createElement('tr');
    const values = [name,yen(paid[i]),yen(shares[i])];
    values.forEach((value,j)=>{
      const td = document.createElement('td');
      td.textContent = j ? value.slice(0,-1) : value;
      tr.append(td);
    });
    document.querySelector('tbody').append(tr);
    lines.push(name + '　' + values.slice(1).join(' / '));
  });
  report = lines.join('\n');
  $('share').disabled = false;
}

$('people').oninput = recalc;
$('add').onclick = () => { const who = addPerson(); recalc(); who.focus(); };
$('undo').onclick = () => {
  if (!removed || rows().length>=26) return;
  $('people').insertBefore(removed.row,rows()[removed.index] || null);
  removed = null;
  recalc();
};
$('sample').onclick = () => {
  $('people').replaceChildren();
  addPerson('あおい','7200+700');
  addPerson('さき','3600');
  addPerson('けん','0');
  recalc();
};
$('share').onclick = () => share(report,'旅のわりかん');
if (!navigator.share) $('share').textContent = '精算をコピー';
for (let i=0;i<3;i++) addPerson();
recalc();

async function share(text,title) {
  const field = $('manual');
  field.hidden = true;
  $('status').textContent = '';
  if (navigator.share) {
    try {
      await navigator.share({text,title});
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    $('status').textContent = 'コピーしました。';
  } catch {
    $('status').textContent = '下の文を選択してコピーしてください。';
    field.value = text;
    field.hidden = false;
    field.select();
  }
}
