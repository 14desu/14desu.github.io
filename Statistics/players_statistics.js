import { buildSearchIndex, colorScale, escapeHtml as esc, initializeShell, loadStatistics,
    normalize, number as n, searchEntries, searchHref, tierBadge, tierFor, tr, setupLanguageTransfer, updateLanguageLinks, restoreChartControls,
    getRatingMode, setRatingMode, modePlayer, recentReason } from "./players_statistics_core.js?v=20261230-2";
import { updateReference } from "./players_statistics_reference.js?v=20261230-2";

const defaultTitle = document.title;
const input = document.getElementById("player-search");
const suggestions = document.getElementById("search-suggestions");
const result = document.getElementById("search-result");
const status = document.getElementById("data-status");
let data, entries = [], matches = [], active = -1, currentGroup = null, selection = null;
let sortKey = "xRating", sortDirection = -1;
const typeLabels = { account: tr('계정', 'Account'), fleet: tr('함대', 'Fleet'), squadron: tr('전대', 'Squadron') };

const transfer = setupLanguageTransfer(() => ({ draft: input.value, sortKey, sortDirection }));
if (transfer) ({ sortKey, sortDirection } = transfer);
initializeShell();

function scopeDescription(mode = getRatingMode()) {
    const scope = data.modes[mode];
    return `${tr(mode === 'recent' ? '최근' : '전체', scope.label)} · ${scope.from ? `${scope.from} → ` : ''}${scope.to} · ${tr(`${scope.minBattles}전 이상`, `${scope.minBattles}+ battles`)}`;
}
function updateModeControls() {
    updateLanguageLinks();
    for (const link of document.querySelectorAll('.ps-pages a')) link.search = getRatingMode() === 'recent' ? '?mode=recent' : '';
    for (const button of document.querySelectorAll('[data-rating-mode]')) {
        const active = button.dataset.ratingMode === getRatingMode();
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
    }
    if (!data) return;
    const scope = data.modes[getRatingMode()];
    const period = scope.from ? `${scope.from} → ${scope.to}` : scope.to;
    document.getElementById('rating-scope-status').textContent = `${data.server} · ${period} · ${tr(`${scope.minBattles}전 이상 산정`, `Rated from ${scope.minBattles} battles`)} · ${n(scope.ratedAccountCount)}`;
}
function refreshReference() {
    updateReference(data, selection?.type === 'account' ? selection.members[0] : null,
        selection && selection.type !== 'account' ? selection : null, getRatingMode());
}

function closeSuggestions() {
    suggestions.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    active = -1;
}

function showSuggestions() {
    matches = searchEntries(entries, input.value);
    active = -1;
    if (!input.value.trim()) return closeSuggestions();
    suggestions.innerHTML = matches.length ? matches.map((entry, i) => `<li role="option" id="suggestion-${i}" aria-selected="false" data-index="${i}">
        <span class="ps-kind">${typeLabels[entry.type]}</span><span class="ps-suggest-name">${esc(entry.name)}
        <span class="ps-suggest-meta">${entry.type === 'squadron' ? `${esc(entry.fleet || tr('함대 없음', 'No fleet'))} · ` : ''}${entry.type === 'account' ? esc(entry.members[0].fleet || tr('함대 없음', 'No fleet')) : `${n(entry.members.length)}${tr('개 계정', ' accounts')}`}</span></span></li>`).join("")
        : `<li role="option" aria-disabled="true">${tr('일치하는 계정·함대·전대가 없습니다.', 'No matching accounts, fleets or squadrons.')}</li>`;
    suggestions.hidden = false;
    input.setAttribute("aria-expanded", "true");
}

function setActive(index) {
    active = index;
    [...suggestions.querySelectorAll("[data-index]")].forEach((element, i) => element.setAttribute("aria-selected", String(i === index)));
    const element = document.getElementById(`suggestion-${index}`);
    if (element) { input.setAttribute("aria-activedescendant", element.id); element.scrollIntoView({ block: "nearest" }); }
}

function navigate(entry) {
    const href = searchHref(entry.type, entry.name, entry.fleet);
    history.pushState(null, "", href);
    updateLanguageLinks();
    input.value = entry.name;
    closeSuggestions();
    renderSelection(entry);
}

function renderFromUrl() {
    const params = new URLSearchParams(location.search);
    setRatingMode(params.get('mode'));
    updateModeControls();
    const type = params.get("type") || "account";
    const query = params.get("q") || "";
    const hasFleet = params.has("fleet");
    const candidates = entries.filter(entry => entry.type === type && entry.key === normalize(query)
        && (type !== "squadron" || !hasFleet || normalize(entry.fleet) === normalize(params.get("fleet"))));
    input.value = query;
    if (candidates.length === 1) return renderSelection(candidates[0]);
    currentGroup = null;
    selection = null;
    refreshReference();
    if (query) {
        result.innerHTML = `<section class="card sailor-card ps-panel"><div class="card-body ps-empty"><h3>${candidates.length > 1 ? tr('같은 이름의 전대가 여러 함대에 있습니다.', 'Several fleets have a squadron with this name.') : tr('검색 결과가 없습니다.', 'No results found.')}</h3><p class="ps-muted">${tr('자동완성에서 원하는 계정·함대·전대를 선택하세요.', 'Choose an account, fleet or squadron from the suggestions.')}</p></div></section>`;
        showSuggestions();
    } else {
        result.innerHTML = ratingOverview();
    }
    document.title = defaultTitle;
}

const metrics = ['xRating', 'xWin', 'xSunk'];
const rankings = new Map();

function metricRanks(mode, metric) {
    const key = mode + metric;
    if (rankings.has(key)) return rankings.get(key);
    const rows = data.players.map(player => ({
        account: player.account,
        score: (mode === 'recent' ? player.recent : player)?.rating?.[metric]
    })).filter(row => Number.isFinite(row.score))
        .sort((a, b) => b.score - a.score || a.account.localeCompare(b.account));
    const byScore = new Map(), leaders = [];
    rows.forEach(({ account, score }, index) => {
        if (!byScore.has(score)) byScore.set(score, index + 1);
        const rank = byScore.get(score);
        if (rank <= 5) leaders.push({ account, score, rank });
    });
    const result = { byScore, leaders, count: rows.length };
    rankings.set(key, result);
    return result;
}

function ratingOverview() {
    const mode = getRatingMode();
    return `<section class="card sailor-card ps-panel">
        <h3 class="card-header">${tr('NF 레이팅이란?', 'How NF ratings work')}</h3>
        <div class="card-body">
            <p>${tr('NF 레이팅은 네이비필드 공식 랭킹(Official Ranking)의 전적 데이터를 통계적으로 분석해 각 계정의 상대적인 전투 성과를 보여줍니다.',
                'NF ratings use statistical analysis of battle records from NavyFIELD’s Official Ranking to show how each account performs relative to other eligible accounts.')}</p>
            <ul class="list-unstyled mb-2">
                <li class="mb-1"><strong>xWin</strong> — ${tr('승률의 백분위', 'Win rate percentile')}</li>
                <li class="mb-1"><strong>xSunk</strong> — ${tr('전투당 평균 항공모함(CV)·전함(BB)·잠수함(SS) 격침 수의 백분위', 'Percentile of the average number of carriers (CV), battleships (BB) and submarines (SS) sunk per battle')}</li>
                <li><strong>xRating</strong> — ${tr('xWin과 xSunk의 평균을 다시 백분위로 환산한 종합 점수', 'Percentile of the average of xWin and xSunk')}</li>
            </ul>
            <p class="ps-muted">${tr('예를 들어 xRating이 90이면 해당 기간 평가 대상 중 상위 약 10%에 해당합니다.', 'For example, an xRating of 90 places you in roughly the top 10% of rated accounts for the selected period.')}</p>
            <h4 class="h6">${tr('지표별 상위 5위', 'Top 5 by metric')} · ${esc(scopeDescription())}</h4>
            <div class="ps-score-grid ps-leaders">${metrics.map(metric => {
                const { leaders } = metricRanks(mode, metric);
                return `<section class="ps-score-card"><h5 class="h6">${metric}</h5>
                    ${leaders.map(({ rank, account, score }) => `<div class="ps-leader">
                        <strong>#${rank}</strong><a href="${searchHref('account', account)}">${esc(account)}</a><span>${n(score, 2)}</span>
                    </div>`).join('') || tr('산정 대상 없음', 'No rated accounts')}</section>`;
            }).join('')}</div>
        </div></section>`;
}

function entityLink(type, name, fleet) {
    return name ? `<a href="${esc(searchHref(type, name, fleet))}">${esc(name)}</a>` : tr('없음', 'None');
}

function scoreCard(label, value, mode, description) {
    const primary = label === 'xRating';
    const ranks = value == null ? null : metricRanks(mode, label);
    const rank = ranks?.byScore.get(value);
    const tier = tierFor(value, data.tiers);
    return `<div class="ps-score-card${primary ? ' ps-primary-score' : ''}" style="--tier:${tier?.color || '#b9c5d0'}"><div class="ps-score-label">${label}</div>
        ${rank ? `<small>${tr(`${n(ranks.count)}명 중 ${n(rank)}위`, `Rank #${n(rank)} of ${n(ranks.count)}`)}</small>` : ''}
        <div class="ps-score-value">${value == null ? '—' : n(value, 2)}</div>${tierBadge(value, data.tiers)}
        ${value == null ? '' : colorScale(data.tiers, value, label)}<small>${description}</small></div>`;
}

function renderPlayer(player) {
    currentGroup = null;
    const rating = player.rating;
    const officialUrl = player.officialId ? `https://www.navyfield.com/Community/Ranking/View.aspx?category=1&server=1&num=${player.officialId}` : data.sources.official;
    result.innerHTML = `<section class="card sailor-card ps-panel"><div class="card-header">${tr('전체 계정 전적', 'Overall · Account Statistics')}</div><div class="card-body">
        <div class="ps-identity"><div><p class="ps-eyebrow">${tr('공식 순위', 'Official rank')} #${n(player.rank)}</p><h2>${esc(player.account)}</h2><p class="ps-muted">${typeLabels.fleet} ${entityLink('fleet', player.fleet)} &nbsp;·&nbsp; ${typeLabels.squadron} ${entityLink('squadron', player.squadron, player.fleet)}</p></div><a class="btn btn-outline-secondary btn-sm ps-button" href="#rating-reference">${tr('그래프에서 내 위치 보기 ↓', 'View position in charts ↓')}</a></div>
        <div class="ps-score-grid">${scoreCard('xRating', rating?.xRating, 'overall', rating ? tr(`상위 약 ${n(100 - rating.xRating, 2)}% · 종합 백분위`, `Top ~${n(100 - rating.xRating, 2)}% · overall percentile`) : tr(`${data.minBattles}전 이상부터 산정`, `Requires ${data.minBattles}+ battles`))}
            ${scoreCard('xWin', rating?.xWin, 'overall', tr('승률의 백분위', 'Win rate percentile'))}
            ${scoreCard('xSunk', rating?.xSunk, 'overall', tr('평균 CV+BB+SS 격침의 백분위', 'Average CV+BB+SS sunk percentile'))}</div>
        ${rating ? '' : `<p class="ps-muted mt-3">${tr(`현재 ${n(player.battles)}전으로 레이팅 산정 대상이 아닙니다. 공식 전적은 아래에서 확인할 수 있습니다.`, `Unrated: ${n(player.battles)} battles. Official statistics are available below.`)}</p>`}
        <dl class="ps-major-grid"><div><dt>${tr('승률 · WinRate', 'Win rate')}</dt><dd>${n(player.winRate, 2)}${player.winRate == null ? '' : '%'}</dd><small>${n(player.win)}${tr('승', ' wins')}</small></div>
            <div><dt>${tr('전투 수 · Battles', 'Battles')}</dt><dd>${n(player.battles)}</dd><small>${tr('누적 전투', 'Lifetime battles')}</small></div>
            <div><dt>${tr('평균 주요함급 격침 · AvgSunk', 'Average major ships sunk')}</dt><dd>${n(player.avgSunk, 3)}</dd><small>CV+BB+SS · ${tr('격침수/판', 'sunk/battle')}</small></div>
            <div><dt>${tr('누적 주요함급 격침', 'Total major ships sunk')}</dt><dd>${n(player.majorSunk)}</dd><small>CV+BB+SS · ${tr('격침수', 'sunk')}</small></div></dl>
        <p class="ps-muted mb-0">${tr('공식 갱신일', 'Issue date')} ${esc(data.issueDate)} &nbsp;·&nbsp; ${tr('마지막 접속', 'Last connected')} ${esc(player.lastConnected || tr('기록 없음', 'Unknown'))} &nbsp;·&nbsp; ${esc(data.server)}</p>
        </div></section>${renderRecent(player)}<section class="card sailor-card ps-panel"><details class="ps-detail" open><summary class="card-header">${tr('공식 전적 상세 정보', 'Detailed official statistics')}</summary><div class="card-body"><div class="ps-detail-grid">
            <div><span>${tr('공식 순위', 'Official rank')}</span><strong>${n(player.rank)}</strong></div><div><span>${tr('Overall Rankings 점수', 'Overall score')}</span><strong>${n(player.overallScore)}</strong></div><div><span>Tonnage Sunken</span><strong>${n(player.tonnageSunken)}</strong></div></div>
            <h3 class="h6 mb-3">${tr('함종별 격침 수', 'Ships sunk by class')}</h3><div class="ps-sunk-grid">${['ff','dd','cl','ca','cv','bb','ss'].map(kind => `<div><span>${kind.toUpperCase()} Sunk</span><strong>${n(player[`${kind}Sunk`])}</strong></div>`).join('')}</div>
            ${player.tonnageSunken < 0 ? `<p class="ps-muted mt-3">${tr('Tonnage Sunken의 음수는 공식 표시값을 보존한 것이며 레이팅에 사용하지 않습니다.', 'Negative tonnage is preserved from the official source and is not used in ratings.')}</p>` : ''}
            <p class="mt-3 mb-0"><a href="${esc(officialUrl)}" target="_blank" rel="noopener">${tr('공식 홈페이지 전적 보기 ↗', 'View official statistics ↗')}</a></p></div></details></section>`;
    document.title = `${player.account} · ${tr('NF 전적 검색', 'NF Player Statistics')}`;
}

function renderRecent(player) {
    const stats = player.recent, scope = data.modes.recent, rating = stats.rating;
    return `<section id="recent-statistics" class="card sailor-card ps-panel"><h3 class="card-header">${tr('최근 전적', 'Recent · Period statistics')}</h3><div class="card-body">
        <p class="ps-muted">${esc(scopeDescription('recent'))}</p>
        <div class="ps-score-grid">${scoreCard('xRating', rating?.xRating, 'recent', tr('최근 종합 백분위', 'Recent overall percentile'))}
        ${scoreCard('xWin', rating?.xWin, 'recent', tr('최근 승률 백분위', 'Recent win rate percentile'))}
        ${scoreCard('xSunk', rating?.xSunk, 'recent', tr('최근 평균 격침 백분위', 'Recent average sunk percentile'))}</div>
        ${rating ? '' : `<p class="ps-muted mt-3">${esc(recentReason(stats.status, scope.minBattles))}</p>`}
        <dl class="ps-major-grid"><div><dt>${tr('승률 · WinRate', 'Win rate')}</dt><dd>${n(stats.winRate, 2)}${stats.winRate == null ? '' : '%'}</dd><small>${n(stats.win)}${tr('승', ' wins')}</small></div>
        <div><dt>${tr('전투 수 · Battles', 'Battles')}</dt><dd>${n(stats.battles)}</dd><small>${tr('기간 내 증가 전투', 'Additional battles in period')}</small></div>
        <div><dt>${tr('평균 주요함급 격침', 'Average major ships sunk')}</dt><dd>${n(stats.avgSunk, 3)}</dd><small>CV+BB+SS · ${tr('격침수/판', 'sunk/battle')}</small></div>
        <div><dt>${tr('기간 주요함급 격침', 'Major ships sunk in period')}</dt><dd>${n(stats.majorSunk)}</dd><small>CV+BB+SS</small></div></dl>
        <p class="ps-muted mb-0">${tr('전체와 최근 전적은 각각의 평가 대상 안에서 백분위를 계산합니다.', 'Overall and Recent percentiles are calculated within their respective eligible cohorts.')}</p></div></section>`;
}

const columns = [
    ['account', typeLabels.account], ['fleet', typeLabels.fleet], ['squadron', typeLabels.squadron], ['battles', tr('전투 수', 'Battles')], ['winRate', tr('승률', 'WinRate')],
    ['avgSunk', tr('평균 격침', 'AvgSunk')], ['xRating', 'xRating'], ['xWin', 'xWin'], ['xSunk', 'xSunk'], ['lastConnected', tr('최종 접속', 'Last connected')]
];
function sortValue(player, key) {
    return ['xWin','xSunk','Rating','xRating'].includes(key) ? player.rating?.[key] ?? null : player[key];
}

function renderGroup(entry) {
    currentGroup = entry;
    const members = entry.members.map(player => modePlayer(player)).sort((a, b) => {
        const av = sortValue(a, sortKey), bv = sortValue(b, sortKey);
        if (av == null && bv != null) return 1;
        if (bv == null && av != null) return -1;
        const order = typeof av === 'string' ? av.localeCompare(bv ?? '') : (av ?? 0) - (bv ?? 0);
        return order * sortDirection || a.account.localeCompare(b.account);
    });
    const rated = members.filter(player => player.rating).length;
    result.innerHTML = `<section class="card sailor-card ps-panel"><div class="card-header">${typeLabels[entry.type]} · ${tr('소속 계정 전적', 'Member statistics')} · ${getRatingMode() === 'recent' ? 'Recent' : 'Overall'}</div><div class="card-body"><div class="ps-identity"><div><p class="ps-eyebrow">${typeLabels[entry.type].toUpperCase()}</p><h2>${esc(entry.name)}</h2><p class="ps-muted">${entry.type === 'squadron' ? `Fleet ${entityLink('fleet', entry.fleet)} · ` : ''}${tr(`소속 ${n(members.length)}개 Account · 레이팅 산정 ${n(rated)}개`, `${n(members.length)} accounts · ${n(rated)} rated`)}</p><p class="ps-muted">${esc(scopeDescription())}</p></div></div>
        <div class="ps-table-toolbar"><p class="ps-muted mb-0">${tr('소속 계정을 모두 표시합니다. 표 제목으로 정렬하고 계정명을 선택해 상세 전적을 확인하세요.', 'All members are shown. Select a column to sort or an account to view details.')}</p></div>
        <div class="ps-table-wrap"><table class="table table-bordered table-sm ps-table"><caption>${esc(entry.name)} · ${tr('소속 계정 주요 전적 · 평균 주요함급 격침은 CV+BB+SS 격침수/판', 'Member statistics · AvgSunk = CV+BB+SS sunk/battle')}</caption><thead><tr>${columns.map(([key,label]) => `<th scope="col" aria-sort="${sortKey === key ? (sortDirection === 1 ? 'ascending' : 'descending') : 'none'}"><button type="button" data-sort="${key}">${key === 'battles' ? tr('전투 수', label) : key === 'winRate' ? tr('승률', label) : key === 'avgSunk' ? tr('평균 주요함급 격침', label) : key === 'lastConnected' ? tr('마지막 접속', label) : label}${sortKey === key ? sortDirection === 1 ? ' ↑' : ' ↓' : ''}</button></th>`).join('')}</tr></thead><tbody>${members.map(player => `<tr>
            <td><a href="${searchHref('account', player.account)}">${esc(player.account)}</a></td><td>${entityLink('fleet', player.fleet)}</td><td>${entityLink('squadron', player.squadron, player.fleet)}</td><td>${n(player.battles)}</td><td>${n(player.winRate, 2)}${player.winRate == null ? '' : '%'}</td><td>${n(player.avgSunk, 3)}</td>
            ${['xRating','xWin','xSunk'].map(key => `<td class="ps-rating-cell">${n(player.rating?.[key], 2)}${key === 'xRating' ? `<br>${tierBadge(player.rating?.xRating, data.tiers)}` : ''}</td>`).join('')}
            <td>${esc(player.lastConnected || '—')}</td></tr>`).join('')}</tbody></table></div>
        <p class="ps-muted mb-0">${tr('공식 갱신일', 'Issue date')} ${esc(data.issueDate)} · ${tr(`${data.modes[getRatingMode()].minBattles}전 미만은 레이팅 미산정입니다. 티어는 xRating 기준입니다.`, `Accounts below ${data.modes[getRatingMode()].minBattles} battles are unrated. Tiers use xRating.`)}</p></div></section>`;
    document.title = `${entry.name} · NF ${typeLabels[entry.type]}`;
}

function renderSelection(entry) {
    selection = entry;
    if (entry.type === 'account') renderPlayer(entry.members[0]); else renderGroup(entry);
    refreshReference();
}

input.addEventListener('input', showSuggestions);
input.addEventListener('focus', () => { if (input.value.trim()) showSuggestions(); });
input.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape') { closeSuggestions(); return; }
    if (['ArrowDown','ArrowUp'].includes(event.key)) {
        event.preventDefault();
        if (suggestions.hidden) showSuggestions();
        if (matches.length) setActive((active + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length);
    }
});
suggestions.addEventListener('mousedown', event => event.preventDefault());
suggestions.addEventListener('click', event => {
    const option = event.target.closest('[data-index]');
    if (option) navigate(matches[Number(option.dataset.index)]);
});
document.addEventListener('click', event => { if (!event.target.closest('#search-form')) closeSuggestions(); });
input.addEventListener('blur', closeSuggestions);
document.getElementById('search-form').addEventListener('submit', event => {
    event.preventDefault();
    if (!data) return;
    if (active >= 0 && matches[active]) return navigate(matches[active]);
    const found = searchEntries(entries, input.value);
    const exact = found.filter(entry => entry.key === normalize(input.value));
    if (exact.length === 1) navigate(exact[0]);
    else if (found.length === 1) navigate(found[0]);
    else { showSuggestions(); if (matches.length) setActive(0); }
});
result.addEventListener('click', event => {
    const sort = event.target.closest('[data-sort]');
    if (sort && currentGroup) {
        sortDirection = sortKey === sort.dataset.sort ? -sortDirection : sort.dataset.sort === 'account' ? 1 : -1;
        sortKey = sort.dataset.sort; renderGroup(currentGroup);
    }
});
window.addEventListener('popstate', () => { closeSuggestions(); if (data) renderFromUrl(); });

document.addEventListener('click', event => {
    const modeButton = event.target.closest('[data-rating-mode]');
    if (modeButton && data) {
        setRatingMode(modeButton.dataset.ratingMode);
        const url = new URL(location.href);
        if (getRatingMode() === 'recent') url.searchParams.set('mode', 'recent'); else url.searchParams.delete('mode');
        history.pushState(null, '', url);
        updateModeControls();
        if (selection) renderSelection(selection); else renderFromUrl();
        return;
    }
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href]');
    if (!link || link.target) return;
    const url = new URL(link.href, location.href);
    if (url.origin === location.origin && url.pathname === location.pathname && url.searchParams.has('q')) {
        event.preventDefault(); history.pushState(null, '', url); closeSuggestions(); renderFromUrl();
    }
});
window.addEventListener('nf-select-account', event => {
    const entry = entries.find(e => e.type === 'account' && e.name === event.detail);
    if (entry) navigate(entry);
});

function updateStatus() {
    if (data) status.textContent = tr(
        `${data.server} · 공식 갱신일 ${data.issueDate} · ${n(data.accountCount)}개 계정 · 전체 ${n(data.ratedAccountCount)}개 (${data.minBattles}전 이상) · 최근 ${n(data.modes.recent.ratedAccountCount)}개 (${data.modes.recent.minBattles}전 이상)`,
        `${data.server} · Issue date ${data.issueDate} · ${n(data.accountCount)} accounts · Overall ${n(data.ratedAccountCount)} (${data.minBattles}+ battles) · Recent ${n(data.modes.recent.ratedAccountCount)} (${data.modes.recent.minBattles}+ battles)`);
    else status.textContent = document.getElementById('retry-data').hidden
        ? tr('공식 전적과 레이팅 데이터를 불러오는 중입니다.', 'Loading official statistics and ratings…')
        : tr('전적 데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.', 'Unable to load statistics. Please try again.');
}

async function start() {
    const retry = document.getElementById('retry-data');
    retry.hidden = true;
    updateStatus();
    status.classList.remove('ps-error');
    try {
        data = await loadStatistics();
        entries = buildSearchIndex(data.players);
        updateStatus();
        input.disabled = false;
        document.getElementById('search-submit').disabled = false;
        renderFromUrl();
        if (transfer) {
            input.value = transfer.draft;
            restoreChartControls(transfer);
        }
    } catch (error) {
        console.error('Unable to initialize player statistics:', error);
        status.classList.add('ps-error');
        retry.hidden = false;
        updateStatus();
    }
}
document.getElementById('retry-data').addEventListener('click', start);
start();
