const resorts=[['川場スキー場','群馬県',36.779,139.117,140,190,'https://www.kawaba.co.jp/'],['たんばらスキーパーク','群馬県',36.786,139.070,155,210,'https://www.tambara.co.jp/'],['かぐらスキー場','新潟県',36.897,138.779,170,130,'https://www.princehotels.co.jp/ski/kagura/'],['丸沼高原スキー場','群馬県',36.815,139.328,175,250,'https://www.marunuma.jp/'],['苗場スキー場','新潟県',36.791,138.784,180,170,'https://www.princehotels.co.jp/ski/naeba/'],['GALA湯沢','新潟県',36.951,138.800,165,100,'https://gala.co.jp/'],['神立スノーリゾート','新潟県',36.910,138.810,165,130,'https://www.kandatsu.com/'],['ハンターマウンテン塩原','栃木県',36.937,139.756,160,220,'https://www.hunter.co.jp/'],['軽井沢プリンスホテルスキー場','長野県',36.338,138.639,150,110,'https://www.princehotels.co.jp/ski/karuizawa/'],['シャトー塩沢スキー場','新潟県',37.032,138.829,190,180,'https://www.chateau-shiozawa.com/']].map(([name,area,lat,lon,car,train,url])=>({name,area,lat,lon,car,train,url}));
const $=id=>document.getElementById(id), date=$('date');const day=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(d);date.min=date.value=day(new Date());date.max=day(new Date(Date.now()+15*86400000));const fmt=(v,u)=>v==null?'未取得':Number(v).toFixed(1)+u;const weather=c=>c==null?'未取得':c===0?'☀ 晴れ':c<=3?'☁ 曇り・晴れ':c<=48?'霧':[71,73,75,77,85,86].includes(c)?'❄ 雪':c>=95?'雷雨':'雨・霧雨';
async function get(r,d){const p=new URLSearchParams({latitude:r.lat,longitude:r.lon,daily:'weather_code,temperature_2m_max,temperature_2m_min,snowfall_sum,wind_speed_10m_max,precipitation_probability_max',timezone:'Asia/Tokyo',wind_speed_unit:'ms',forecast_days:'16'});const res=await fetch('https://api.open-meteo.com/v1/forecast?'+p);if(!res.ok)throw Error('API');const {daily:x}=await res.json(),i=x.time.indexOf(d);if(i<0)throw Error('date');const history=x.time.slice(0,i+1).map((day,j)=>({day,snow:x.snowfall_sum[j]}));return {...r,history,total:history.some(v=>v.snow==null)?null:history.reduce((a,v)=>a+v.snow,0),snow:x.snowfall_sum[i],max:x.temperature_2m_max[i],min:x.temperature_2m_min[i],wind:x.wind_speed_10m_max[i],rain:x.precipitation_probability_max[i],weather:weather(x.weather_code[i]),updated:new Date().toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})}}
function render(r,mode,d){const link=`<a href="${r.url}" target="_blank" rel="noopener noreferrer">公式サイト ↗</a> ・ <a href="https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lon}&travelmode=driving" target="_blank" rel="noopener">地図で経路確認 ↗</a>`;const title=`<h2>${r.name}</h2><p>${r.area} | ${r.car==null?"経路未取得":`約${Math.floor(r.car/60)}時間${r.car%60}分 / ${r.km}km`}</p>`;if(r.error)return `<article>${title}<p>気象情報を取得できませんでした。</p>${link}${reportPanel(r)}</article>`;const metrics=[['最高気温',fmt(r.max,'℃')],['最低気温',fmt(r.min,'℃')],['予想降雪量',fmt(r.snow,'cm')],['最大風速',fmt(r.wind,'m/s')],['最大降水確率',fmt(r.rain,'%')],['実測積雪量',fmt(readReport(r.name).depth,'cm')]];const max=Math.max(1,...r.history.map(v=>v.snow??0));return `<article>${title}<p>${d} | ${r.weather}</p><div class="metrics">${metrics.map(([k,v])=>`<div class="metric"><small>${k}</small><strong>${v}</strong></div>`).join('')}</div><div class="total">本日から予定日までの累計予想降雪量<strong>${fmt(r.total,'cm')}</strong></div><h4>日別降雪量予報（cm）</h4><div class="chart">${r.history.map(v=>`<div class="col">${fmt(v.snow,'')}<div class="track"><div class="bar" style="height:${(v.snow??0)/max*100}%"></div></div>${v.day.slice(5)}</div>`).join('')}</div><p class="note">予報値であり実際の積雪量とは異なります。取得日時：${r.updated}<br></p>${link}${reportPanel(r)}</article>`}

// 出発地点を座標に変換する（Open-Meteoの地名検索）
async function locate(name) {
    if (['北赤羽駅','北赤羽'].includes(name)) return {latitude:35.787,longitude:139.706,name:'北赤羽駅（概略）'};
    const params = new URLSearchParams({name, count:10, language:'ja'});
    const response = await fetch('https://geocoding-api.open-meteo.com/v1/search?' + params);
    if (!response.ok) throw Error('地名検索に失敗');
    const data = await response.json();
    const matches = (data.results || []).filter(x => x.country_code === 'JP');
    if (!matches.length) throw Error('地点が見つかりません。市区町村名を試してください。');
    return matches[0];
}

// 道路ネットワークから全候補への所要時間・距離を一括取得
async function routes(origin) {
    const coords = [[origin.longitude,origin.latitude], ...resorts.map(r=>[r.lon,r.lat])];
    const url = 'https://router.project-osrm.org/table/v1/driving/' + coords.map(c=>c.join(',')).join(';') + '?sources=0&annotations=duration,distance';
    const response = await fetch(url);
    if (!response.ok) throw Error('経路APIに接続できません');
    const data = await response.json();
    if (data.code !== 'Ok' || !data.durations || !data.distances) throw Error('経路データを取得できません');
    return resorts.map((r,i)=>({...r,car:data.durations[0][i+1]==null?null:Math.round(data.durations[0][i+1]/60),km:data.distances[0][i+1]==null?null:Math.round(data.distances[0][i+1]/1000)}));
}

// 検索・絞り込み・気象予報取得
async function search() {
    const d=date.value, sort=$('sort').value, limit=Number($('limit').value)*60;
    const name=$('origin').value.trim();
    if (!name || !d || d<date.min || d>date.max) { $('status').textContent='出発地点と本日から15日先までの日付を指定してください'; return; }
    $('search').disabled=true;
    $('results').innerHTML='';
    $('status').textContent='経路を取得中…';
    try {
        const origin=await locate(name);
        localStorage.setItem('snow-origin',name);
        const candidates=await routes(origin);
        const selected=candidates.filter(r=>r.car==null || r.car<=limit);
        $('status').textContent='気象情報を取得中…';
        const list=await Promise.all(selected.map(async r=>{try{return await get(r,d)}catch{return {...r,error:true}}}));
        list.sort((a,b)=>sort==='time'?(a.car??Infinity)-(b.car??Infinity):(b[sort]??-1)-(a[sort]??-1));
        $('results').innerHTML=list.map(r=>render(r,'car',d)).join('');
        await showOfficial();
        $('status').textContent=`出発地点: ${origin.name} ${origin.admin1||''} / ${list.length}件（経路不明 ${list.filter(r=>r.car==null).length}件、気象取得失敗 ${list.filter(r=>r.error).length}件）`;
    } catch(e) { $('status').textContent=e.message; }
    finally { $('search').disabled=false; }
}
// 公式情報を手動で確認し、端末内に保存する。
function readReport(name) {
    try { return JSON.parse(localStorage.getItem('snow-report:' + name)) || {}; }
    catch { return {}; }
}
function reportPanel(r) {
    const v = readReport(r.name);
    const status = ['未確認','営業中','営業休止','オープン前'];
    const numeric = (key) => Number.isFinite(v[key]) ? v[key] : '';
    return `<details class="report"><summary>営業・積雪情報：${status.includes(v.status) ? v.status : '未確認'}</summary>
        <p>公式サイトで確認した情報を記録できます。自動取得ではありません。</p>
        <a href="${r.url}" target="_blank" rel="noopener noreferrer">公式サイトで営業情報・ライブカメラを探す ↗</a>
        <form data-resort="${r.name}">
            <label>営業状況<select name="status">${status.map(x=>`<option ${x===v.status?'selected':''}>${x}</option>`).join('')}</select></label>
            <label>実測積雪量（cm）<input name="depth" type="number" min="0" value="${numeric('depth')}"></label>
            <label>滑走可能コース数<input name="courses" type="number" min="0" value="${numeric('courses')}"></label>
            <label>稼働リフト数<input name="lifts" type="number" min="0" value="${numeric('lifts')}"></label>
            <button type="submit">確認情報を保存</button>
            <p class="note">記録日時：${Number.isFinite(v.saved) ? new Date(v.saved).toLocaleString('ja-JP') : '未記録'}</p>
        </form></details>`;
}
$('results').addEventListener('submit', event => {
    const form = event.target;
    if (!form.matches('form[data-resort]')) return;
    event.preventDefault();
    const data = new FormData(form);
    const report = {status:data.get('status'),saved:Date.now()};
    for (const key of ['depth','courses','lifts']) {
        const value = data.get(key);
        if (value !== '') report[key] = Number(value);
    }
    localStorage.setItem('snow-report:' + form.dataset.resort, JSON.stringify(report));
    const resort = resorts.find(r=>r.name===form.dataset.resort);
    const panel = form.closest('details');
    const article = panel.closest('article');
    const metric = [...article.querySelectorAll('.metric')].find(el=>el.querySelector('small')?.textContent==='実測積雪量');
    if (metric) metric.querySelector('strong').textContent=fmt(report.depth,'cm');
    panel.outerHTML=reportPanel(resort);
    article.querySelector('details').open=true;
});
$('origin').value=localStorage.getItem('snow-origin')||'北赤羽駅';
$('search').onclick=search;
search();

// 公式情報は手動記録と分離して表示する。
async function showOfficial() {
    const article = [...document.querySelectorAll('#results article')].find(a => a.querySelector('h2')?.textContent === '川場スキー場');
    if (!article) return;
    const panel = document.createElement('section');
    panel.className = 'official';
    article.append(panel);
    const heading = document.createElement('h4');
    heading.textContent = '公式ゲレンデ情報（現在・川場）';
    panel.append(heading);
    const add = (label, value) => {
        const line = document.createElement('p');
        line.textContent = label + '：' + (value ?? '未取得');
        panel.append(line);
    };
    try {
        const response = await fetch('kawaba.json', {cache: 'no-store'});
        if (!response.ok) throw Error('JSON未取得');
        const data = await response.json();
        add('営業状況', data.status);
        add('実測積雪量', data.snow_depth == null ? null : data.snow_depth + ' cm');
        add('山の気温', data.temperature == null ? null : data.temperature + ' ℃');
        add('雪質', data.snow_quality);
        add('風速', data.wind_speed == null ? null : data.wind_speed + ' m/s');
        add('公式更新日時', data.updated_at);
        add('取得日時', data.fetched_at);
        const link = document.createElement('a');
        link.href = 'https://www.kawaba.co.jp/gelande/';
        link.textContent = '公式情報を確認 ↗';
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        panel.append(link);
        add('注意', '保存済み情報です。滑走予定日の営業を保証しません。');
    } catch { add('取得状況', '公式情報を読み込めませんでした'); }
}
