import { initializeShell, loadStatistics, getRatingMode, setRatingMode, modePlayer, tr, setupLanguageTransfer, restoreChartControls,
    updateLanguageLinks, escapeHtml as esc, number as n, normalize, searchHref, tierBadge, tierFor }
    from './players_statistics_core.js?v=20261230-2';

const byId = id => document.getElementById(id);
const view = document.body.dataset.view;
const content = byId('view-content');
const status = byId('view-status');
const retry = byId('retry');
let data, updateReference;
let page = 0, query = '', sort = 'xRating', descending = true;
const size = 50;
const transfer = setupLanguageTransfer(() => ({ page, query, sort, descending }));
if (transfer) ({ page, query, sort, descending } = transfer);
const panel = (title, body) => `<section class="card sailor-card ps-panel"><h3 class="card-header">${title}</h3><div class="card-body">${body}</div></section>`;
const cards = items => `<div class="ps-features">${items.map(([title,value,detail]) =>
    `<article class="ps-score-card"><span class="ps-score-label">${title}</span><strong class="ps-score-value">${value}</strong><small>${detail}</small></article>`).join('')}</div>`;
const major = () => tr('전투당 주요함 격침', 'Major sinks per battle');
const win = () => tr('승률', 'Win rate');

function reference(scope) {
    content.innerHTML = cards([
        ['xWin', win(), tr('승리 수 ÷ 전투 수 × 100의 백분위', 'Percentile of wins ÷ battles × 100')],
        ['xSunk', major(), tr('CV·BB·SS 격침 합계 ÷ 전투 수의 백분위', 'Percentile of (CV + BB + SS sunk) ÷ battles')],
        ['Rating', '(xWin + xSunk) / 2', tr('두 지표에 동일한 가중치 적용', 'Equal weight for both percentiles')],
        ['xRating', tr('종합 백분위', 'Rating percentile'), tr('90점이면 해당 기간 상위 약 10%', '90 places you in roughly the top 10% for this period')]
    ]) + `<p class="ps-muted">${tr(`${scope.minBattles}전 이상 계정끼리 비교합니다. 동점은 평균 순위를 적용합니다. xRating은 공식 순위와 별도로 계산합니다.`,
        `Accounts with ${scope.minBattles}+ battles are compared using average ranks for ties. xRating is calculated independently of the official rank.`)}</p>`;
    byId('charts').hidden = false;
    updateReference(data, null, null, getRatingMode());
}

function distribution(title, bins, total) {
    const max = Math.max(1, ...bins.map(b => b[1]));
    return panel(title, bins.map(([label, count, color = '#267dc0']) =>
        `<div class="ps-bin"><span>${label}</span><div><i style="background:${color};width:${100*count/max}%"></i></div>
        <span>${n(count)} · ${total ? n(100*count/total,1)+'%' : '—'}</span></div>`).join(''));
}

function histogram(players, key, title, cuts, suffix, color) {
    const counts = cuts.map(() => 0);
    for (const player of players) counts[cuts.findLastIndex(cut => player[key] >= cut)]++;
    return distribution(title, cuts.map((cut,i) => [
        (i === cuts.length-1 ? `≥ ${cut}` : `${cut} – &lt;${cuts[i+1]}`) + suffix, counts[i], color
    ]), players.length);
}

function server(players, rated, scope) {
    const recent = getRatingMode() === 'recent';
    const active = players.filter(p => p.battles > 0 && (!recent || ['rated','below_min_battles'].includes(p.recentStatus)));
    const sum = key => active.reduce((total,p) => total + p[key], 0);
    const battles = sum('battles'), wins = sum('win'), sunk = sum('majorSunk');
    const tiers = [...data.tiers].reverse().map(t => [esc(t.name),
        rated.filter(p => tierFor(p.rating.xRating, data.tiers) === t).length, t.color]);
    const statuses = data.modes.recent.statuses;
    const activity = [
        [tr('산정 대상','Rated'), statuses.rated],
        [tr('기준 미만','Below minimum'), statuses.below_min_battles],
        [tr('전투 없음','No battles'), statuses.no_battles],
        [tr('이전 기록 없음','No baseline'), statuses.no_baseline],
        [tr('기록 불일치','Invalid change'), statuses.invalid_delta]
    ];
    content.innerHTML = cards([
        [tr('전투 참여 계정','Active accounts'), n(active.length), tr(`전체 ${n(data.accountCount)}개 계정 중`, `Of ${n(data.accountCount)} accounts`)],
        [tr('계정별 전투 수 합계','Player battles'), n(battles), tr(`승리 ${n(wins)}회`, `${n(wins)} wins`)],
        [win(), battles ? n(100*wins/battles,2)+'%' : '—', tr('총 승리 수 ÷ 총 전투 수','Total wins ÷ player battles')],
        [major(), battles ? n(sunk/battles,3) : '—', `CV + BB + SS · ${n(sunk)}`]
    ]) + `<p class="ps-muted">${tr('전투 기록이 유효한 1전 이상 계정을 모두 합산했습니다. 같은 전투에 참가한 계정은 각각 집계합니다.',
        'Totals include every account with at least one valid battle. Each participant counts separately in a shared battle.')}</p>
        <h3 class="h5">${tr('레이팅 대상 분포','Rated account distributions')} · ${n(rated.length)}</h3>
        <p class="ps-muted">${tr(`${scope.minBattles}전 이상 계정 기준입니다. 막대 길이는 각 그래프의 최다 구간을 기준으로 표시합니다.`,
        `Accounts with ${scope.minBattles}+ battles. Bars are scaled to the largest group in each chart.`)}</p>
        <div class="ps-distributions">
        ${histogram(rated,'winRate',win(),[0,35,40,45,50,55,60,65],'%','#237ab5')}
        ${histogram(rated,'avgSunk',major()+' · CV + BB + SS',[0,.1,.2,.3,.4,.5,.75,1],'','#14877f')}
        ${distribution(tr('xRating 티어','xRating tiers'),tiers,rated.length)}
        ${recent ? distribution(tr('전체 계정의 최근 활동','Recent activity across all accounts'), activity, data.accountCount)
            : histogram(rated,'battles',tr('전투 수','Battles'),[scope.minBattles,1000,2500,5000,10000,20000,50000],'','#5473a3')}
        </div>`;
}
function leaderboard(rated) {
    const metrics = { xRating:'xRating', winRate:win(), avgSunk:major(), xWin:'xWin', xSunk:'xSunk',
        battles:tr('전투 수','Battles'), majorSunk:'CV + BB + SS' };
    const value = p => p.rating[sort] ?? p[sort];
    rated.sort((a,b) => (value(a)-value(b)) * (descending ? -1 : 1) || a.account.localeCompare(b.account));
    let rank = 0;
    const rows = rated.map((p,i) => {
        if (!i || value(p) !== value(rated[i-1])) rank = i + 1;
        return { p, rank, key:[p.account, p.fleet, p.squadron].map(normalize).join(' ') };
    });
    const hint = tr('계정·함대·전대 검색','Filter by account, fleet or squadron');
    content.innerHTML = `<section class="ps-board">
        <div class="ps-table-toolbar"><input type="search" class="form-control" id="filter" placeholder="${hint}" aria-label="${hint}" value="${esc(query)}">
        <span class="ps-muted">${tr('레이팅 산정 계정만 표시 · 열 제목을 눌러 정렬 · 동점은 공동 순위',
            'Rated accounts only · Select a column to sort · Ties share a rank')}</span></div>
        <div class="ps-table-wrap"><table class="table ps-table"><thead><tr><th>#</th><th>${tr('계정 / 함대 / 전대', 'Account / Fleet / Squadron')}</th>
        ${Object.entries(metrics).map(([key,label]) => `<th ${key===sort ? `aria-sort="${descending?'descending':'ascending'}"` : ''}>
        <button data-sort="${key}">${label} ${key===sort ? descending?'▼':'▲':'↕'}</button></th>`).join('')}</tr></thead>
        <tbody id="rankings"></tbody></table></div>
        <div class="ps-pagination"><button id="prev" class="btn btn-outline-primary btn-sm">← ${tr('이전','Previous')}</button>
        <span id="count" role="status"></span><button id="next" class="btn btn-outline-primary btn-sm">${tr('다음','Next')} →</button></div></section>`;
    function draw() {
        const term = normalize(query);
        const matches = rows.filter(r => r.key.includes(term));
        const start = page*size;
        byId('rankings').innerHTML = matches.slice(start,start+size).map(({p,rank}) =>
            `<tr><td>${n(rank)}</td><td><a href="${searchHref('account',p.account)}"><strong>${esc(p.account)}</strong></a>
            ${p.fleet ? `<br><a class="ps-muted" href="${searchHref('fleet',p.fleet)}">${esc(p.fleet)}</a>` : ''}
            ${p.squadron ? `${p.fleet ? ' · ' : '<br>'}<a class="ps-muted" href="${searchHref('squadron',p.squadron,p.fleet)}">${esc(p.squadron)}</a>` : ''}</td>
            <td>${n(p.rating.xRating,2)}<br>${tierBadge(p.rating.xRating,data.tiers)}</td><td>${n(p.winRate,2)}%</td>
            <td>${n(p.avgSunk,3)}</td><td>${n(p.rating.xWin,2)}</td><td>${n(p.rating.xSunk,2)}</td>
            <td>${n(p.battles)}</td><td>${n(p.majorSunk)}</td></tr>`).join('');
        byId('count').textContent = matches.length ? `${n(start+1)}–${n(Math.min(start+size,matches.length))} / ${n(matches.length)}` : tr('검색 결과 없음','No results');
        byId('prev').disabled = !page;
        byId('next').disabled = start+size >= matches.length;
        content.querySelector('.ps-table-wrap').scrollTop = 0;
    }
    byId('filter').oninput = e => { query = e.target.value; page = 0; draw(); };
    byId('prev').onclick = () => { page--; draw(); };
    byId('next').onclick = () => { page++; draw(); };
    for (const button of content.querySelectorAll('[data-sort]')) button.onclick = () => {
        descending = sort !== button.dataset.sort || !descending;
        sort = button.dataset.sort;
        page = 0;
        const left = content.querySelector('.ps-table-wrap').scrollLeft;
        leaderboard(rated);
        content.querySelector('.ps-table-wrap').scrollLeft = left;
        content.querySelector(`[data-sort="${sort}"]`).focus({preventScroll:true});
    };
    draw();
}

function render() {
    updateLanguageLinks();
    const mode = getRatingMode();
    for (const link of document.querySelectorAll('.ps-pages a')) link.search = mode === 'recent' ? '?mode=recent' : '';
    for (const button of document.querySelectorAll('[data-rating-mode]')) {
        const active = button.dataset.ratingMode === mode;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
    }
    if (!data) {
        status.textContent = retry.hidden ? tr('통계를 불러오는 중입니다.', 'Loading statistics…') : tr('통계를 불러올 수 없습니다.', 'Unable to load statistics.');
        return;
    }
    status.textContent = '';
    const scope = data.modes[mode];
    const period = scope.from ? `${scope.from} → ${scope.to}` : scope.to;
    byId('rating-scope-status').textContent = `${data.server} · ${period} · ${tr(`${scope.minBattles}전 이상 산정`, `Rated from ${scope.minBattles} battles`)} · ${n(scope.ratedAccountCount)}`;
    if (view === 'reference') return reference(scope);
    const players = data.players.map(p => modePlayer(p,mode));
    const rated = players.filter(p => p.rating);
    if (view === 'server_stats') server(players,rated,scope);
    else leaderboard(rated);
}

for (const button of document.querySelectorAll('[data-rating-mode]')) button.onclick = () => {
    setRatingMode(button.dataset.ratingMode);
    history.replaceState(null,'',location.pathname + (getRatingMode() === 'recent' ? '?mode=recent' : ''));
    page = 0;
    render();
};
window.addEventListener('nf-select-account', event => location.assign(searchHref('account',event.detail)));

async function start() {
    retry.hidden = true;
    render();
    try {
        if (view === 'reference') ({updateReference} = await import('./players_statistics_reference.js?v=20261230-2'));
        data = await loadStatistics();
    } catch (error) {
        console.error(error);
        retry.hidden = false;
    }
    render();
    if (data) restoreChartControls(transfer);
}
initializeShell();
retry.onclick = start;
start();
