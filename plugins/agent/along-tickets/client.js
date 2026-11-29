/**
 * Along 工单 — Client half.
 *
 * A read-only sidebar panel for the tickets the along-health Super Agent
 * cluster produced from Along requests. One row per ticket answers "why did it
 * run, what did it do, how did it end"; the detail view keeps the Trigger text,
 * the Eval Decision with its reason and matched rules, the executor assignment
 * and the full result report.
 *
 * The Host half (`index.js`) serves two loopback routes:
 *   GET /plugin/along-tickets/state
 *   GET /plugin/along-tickets/ticket?id=…
 */
window.__ModuleLoader__.load({
  id: '@local/along-tickets',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const NS = 'alongTickets';
    const PANEL_ID = 'along-tickets';
    const VERSION = '1.2.2';
    const API = '/plugin/along-tickets';
    const REFRESH_MS = 20000;

    const DICTS = {
      zh: {
        title: 'Along 工单',
        subtitle: 'Along 交给 DSH Super Agent 集群的每一次编排：为什么做、怎么执行、结果如何。',
        refresh: '刷新',
        loading: '正在读取工单…',
        loadFailed: '读取失败',
        retry: '重试',
        empty: '还没有 Along 工单',
        emptyHint: '当 Along 通过桥接把动态任务交给 Super Agent 集群后，这里会按时间列出每一次工单。',
        unconfigured: '还没有配置工单库目录（config.stateDir）。',
        dbMissing: '找不到编排库：{path}。检查 along-health 运行时是否在运行、stateDir 是否正确。',
        sqliteMissing: '这台机器上找不到 sqlite3（{path}），面板需要它来只读读取编排库。',
        filterAll: '全部',
        filterUser: '用户',
        filterGoal: '目标',
        allUsers: '全部用户',
        allGoals: '全部目标',
        unknownUser: '未记录用户',
        noGoal: '未关联目标',
        noMatches: '没有符合筛选条件的工单',
        noMatchesHint: '试试选择全部用户或全部目标，或调整状态。',
        filteredCount: '筛选结果：{n} 张工单',
        filterOpen: '待处理',
        filterActive: '进行中',
        filterEnded: '已完成',
        statusOpen: '待处理',
        statusActive: '进行中',
        statusEnded: '已完成',
        decisionAccept: '已受理',
        decisionReject: '已拒绝',
        decisionDeliver: '直接投递',
        decisionStop: '已停止',
        reason: '编排原因',
        result: '结果',
        noReason: '（没有记录原因文本）',
        noResult: '（还没有执行报告）',
        back: '返回列表',
        request: '来自 Along 的请求',
        evaluation: '评估与编排',
        execution: '执行',
        triggerText: '请求原文',
        requestId: 'Request ID',
        source: '来源',
        sender: '发起者',
        via: '送达方式',
        at: '时间',
        initiatedAt: '发起时间',
        strength: '授权强度',
        policy: '策略版本',
        rules: '命中规则',
        direction: '方向判定',
        intent: '意图证据',
        worker: '执行会话',
        master: '编排会话',
        directory: '工作目录',
        assignments: '执行记录',
        assignment: '执行',
        report: '执行报告',
        outcome: '结束状态',
        endedBy: '结束方',
        endedAt: '结束时间',
        reportState: '报告状态',
        startedAt: '开始',
        createdAt: '创建',
        goal: '目标',
        scope: '范围',
        copy: '复制',
        copied: '已复制',
        countAll: '{n} 张工单',
        generated: '读取于 {time}',
        noRules: '（没有记录规则判定）',
        noTrigger: '（没有记录请求原文）',
        unreadable: '数据不完整',
      },
      en: {
        title: 'Along Tickets',
        subtitle: 'Every orchestration Along hands to the DSH Super Agent cluster: why it ran, how it executed, how it ended.',
        refresh: 'Refresh',
        loading: 'Reading tickets…',
        loadFailed: 'Could not read tickets',
        retry: 'Retry',
        empty: 'No Along tickets yet',
        emptyHint: 'Once Along hands a dynamic task to the Super Agent cluster through the bridge, each ticket appears here in time order.',
        unconfigured: 'The ticket database directory (config.stateDir) is not configured.',
        dbMissing: 'Orchestrator database not found: {path}. Check that the along-health runtime is running and stateDir is correct.',
        sqliteMissing: 'sqlite3 was not found on this machine ({path}); the panel needs it to read the orchestrator database read-only.',
        filterAll: 'All',
        filterUser: 'User',
        filterGoal: 'Goal',
        allUsers: 'All users',
        allGoals: 'All goals',
        unknownUser: 'User not recorded',
        noGoal: 'No associated goal',
        noMatches: 'No tickets match these filters',
        noMatchesHint: 'Select all users or all goals, or change the status.',
        filteredCount: '{n} matching tickets',
        filterOpen: 'Waiting',
        filterActive: 'Running',
        filterEnded: 'Ended',
        statusOpen: 'Waiting',
        statusActive: 'Running',
        statusEnded: 'Ended',
        decisionAccept: 'Accepted',
        decisionReject: 'Rejected',
        decisionDeliver: 'Delivered',
        decisionStop: 'Stopped',
        reason: 'Why',
        result: 'Result',
        noReason: '(no reason text recorded)',
        noResult: '(no execution report yet)',
        back: 'Back to list',
        request: 'Request from Along',
        evaluation: 'Evaluation and mandate',
        execution: 'Execution',
        triggerText: 'Request text',
        requestId: 'Request ID',
        source: 'Source',
        sender: 'Sender',
        via: 'Delivery',
        at: 'Time',
        initiatedAt: 'Initiated',
        strength: 'Strength',
        policy: 'Policy version',
        rules: 'Matched rules',
        direction: 'Direction',
        intent: 'Intent evidence',
        worker: 'Executor Session',
        master: 'Orchestrator Session',
        directory: 'Directory',
        assignments: 'Assignments',
        assignment: 'Assignment',
        report: 'Result report',
        outcome: 'Outcome',
        endedBy: 'Ended by',
        endedAt: 'Ended at',
        reportState: 'Report state',
        startedAt: 'Started',
        createdAt: 'Created',
        goal: 'Goal',
        scope: 'Scope',
        copy: 'Copy',
        copied: 'Copied',
        countAll: '{n} tickets',
        generated: 'Read at {time}',
        noRules: '(no rule assessments recorded)',
        noTrigger: '(no request text recorded)',
        unreadable: 'Incomplete data',
      },
    };

    function languageOf(locale) {
      return String(locale || '').toLowerCase().indexOf('zh') === 0 ? 'zh' : 'en';
    }

    function activeLocale(localeFace) {
      try {
        const snapshot = localeFace.getSnapshot();
        if (snapshot && snapshot.active) return snapshot.active;
      } catch (_err) {
        /* fall back to Chinese */
      }
      return 'zh';
    }

    function formatTime(value, lang) {
      const text = typeof value === 'string' ? value : '';
      if (text === '') return '';
      const time = Date.parse(text);
      if (!Number.isFinite(time)) return text;
      try {
        return new Date(time).toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US', {
          year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
        });
      } catch (_err) {
        return text;
      }
    }

    function excerpt(text, max) {
      const value = typeof text === 'string' ? text.trim() : '';
      if (value.length <= max) return value;
      return value.slice(0, Math.max(0, max - 1)).trimEnd() + '…';
    }

    function alongGlyph(size) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' },
        h('path', { d: 'M4.5 7.5h15M4.5 12h15M4.5 16.5h9', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
        h('circle', { cx: 18.5, cy: 16.5, r: 3.1, stroke: 'currentColor', strokeWidth: 1.4 }),
        h('path', { d: 'M18.5 15.1v2.9M17.1 16.5h2.9', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round' }));
    }

    function AlongIcon(props) {
      const size = props && props.size > 0 ? props.size : 20;
      return h('span', { style: { display: 'inline-flex', color: props && props.active ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)' } }, alongGlyph(size));
    }

    const CSS = [
      '.dsh-along-root{box-sizing:border-box;display:flex;flex-direction:column;height:100%;min-height:0;overflow:hidden;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:inherit;font-size:13px;line-height:1.55}',
      '.dsh-along-header{display:flex;align-items:flex-start;gap:14px;padding:18px 24px 12px;border-bottom:1px solid var(--dsw-alias-border-l1)}',
      '.dsh-along-mark{color:var(--dsw-alias-brand-primary);padding-top:2px}.dsh-along-heading{min-width:0;flex:1}.dsh-along-title{margin:0;font-size:17px;line-height:24px}.dsh-along-subtitle{margin:3px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px}',
      '.dsh-along-head-actions{display:flex;align-items:center;gap:8px}.dsh-along-counts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}',
      '.dsh-along-count{padding:2px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-1);font-size:11.5px;white-space:nowrap}',
      '.dsh-along-button{appearance:none;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:inherit;padding:5px 11px;font:inherit;font-size:12px;cursor:pointer}',
      '.dsh-along-button:hover{background:var(--dsw-alias-bg-layer-2)}.dsh-along-button--primary{background:var(--dsw-alias-brand-primary);border-color:transparent;color:white}',
      '.dsh-along-body{flex:1;min-height:0;overflow:auto;padding:14px 24px 24px}',
      '.dsh-along-toolbar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:12px}',
      '.dsh-along-filter{appearance:none;border:1px solid transparent;border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;padding:4px 11px;cursor:pointer}',
      '.dsh-along-filter[data-active=true]{border-color:var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-weight:600}',
      '.dsh-along-select-label{display:flex;align-items:center;gap:7px;color:var(--dsw-alias-label-secondary);font-size:12px;min-width:0;max-width:100%}',
      '.dsh-along-select-caption{flex:none;white-space:nowrap}',
      '.dsh-along-select{box-sizing:border-box;min-width:0;max-width:320px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);padding:6px 10px;font:inherit}',
      '.dsh-along-select:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}.dsh-along-matching{color:var(--dsw-alias-label-secondary);font-size:12px}',
      '.dsh-along-list{display:grid;gap:10px}',
      '.dsh-along-card{display:block;width:100%;text-align:left;appearance:none;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1);color:inherit;font:inherit;padding:13px 15px;cursor:pointer}',
      '.dsh-along-card:hover{border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-along-card-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.dsh-along-card-title{font-weight:650;font-size:13.5px;min-width:0;flex:1;overflow-wrap:anywhere}',
      '.dsh-along-time{color:var(--dsw-alias-label-secondary);font-size:11.5px;white-space:nowrap}',
      '.dsh-along-chip{display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);font-size:10.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap}',
      '.dsh-along-chip[data-kind=ended]{color:var(--dsw-alias-state-success-primary);border-color:var(--dsw-alias-state-success-primary)}',
      '.dsh-along-chip[data-kind=active]{color:var(--dsw-alias-state-warn-primary);border-color:var(--dsw-alias-state-warn-primary)}',
      '.dsh-along-chip[data-kind=reject]{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary)}',
      '.dsh-along-row{display:grid;grid-template-columns:62px 1fr;gap:10px;margin-top:9px}',
      '.dsh-along-row-label{color:var(--dsw-alias-label-secondary);font-size:10.5px;font-weight:650;padding-top:1px}',
      '.dsh-along-row-text{margin:0;font-size:12.5px;overflow-wrap:anywhere}.dsh-along-row-text--muted{color:var(--dsw-alias-label-secondary)}',
      '.dsh-along-empty{margin-top:36px;padding:26px;text-align:center;border:1px dashed var(--dsw-alias-border-l2);border-radius:14px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-along-error{margin-bottom:12px;padding:11px 14px;border:1px solid var(--dsw-alias-state-error-primary);border-radius:10px;color:var(--dsw-alias-state-error-primary);font-size:12px;overflow-wrap:anywhere}',
      '.dsh-along-hint{color:var(--dsw-alias-label-secondary);font-size:12px}',
      '.dsh-along-detail-head{display:flex;align-items:flex-start;gap:10px;margin-bottom:12px}.dsh-along-detail-head h2{margin:0;font-size:16px;line-height:22px;overflow-wrap:anywhere}.dsh-along-detail-meta{display:flex;flex-wrap:wrap;gap:8px;margin-top:5px;color:var(--dsw-alias-label-secondary);font-size:11.5px}',
      '.dsh-along-section{border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);padding:13px 15px;margin-bottom:10px}',
      '.dsh-along-section h3{margin:0 0 9px;font-size:12px;letter-spacing:.02em;color:var(--dsw-alias-label-secondary)}',
      '.dsh-along-kv{display:grid;grid-template-columns:84px 1fr;gap:6px 10px;margin:0 0 8px}.dsh-along-kv dt{color:var(--dsw-alias-label-secondary);font-size:11px}.dsh-along-kv dd{margin:0;font-size:12px;overflow-wrap:anywhere}',
      '.dsh-along-pre{margin:8px 0 0;max-height:260px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;font-size:12px;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1);border-radius:8px;padding:10px}',
      '.dsh-along-reason{margin:0;padding-left:18px}.dsh-along-reason li{margin:0 0 6px;font-size:12.5px;overflow-wrap:anywhere}.dsh-along-code{color:var(--dsw-alias-label-secondary);font-size:10.5px;margin-right:5px}',
      '.dsh-along-rules{display:flex;flex-wrap:wrap;gap:5px;margin:0;padding:0;list-style:none}.dsh-along-rule{font-size:10.5px;padding:1px 7px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}',
      '.dsh-along-link{appearance:none;border:0;background:none;color:var(--dsw-alias-brand-primary);font:inherit;font-size:12px;cursor:pointer;padding:0;margin-right:12px}',
      '.dsh-along-footer{padding:7px 24px;border-top:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:11px;display:flex;gap:12px;flex-wrap:wrap}',
      '@media(max-width:760px){.dsh-along-body{padding:12px 14px 20px}.dsh-along-row{grid-template-columns:1fr}.dsh-along-kv{grid-template-columns:1fr}}',
    ].join('\n');

    function statusLabel(status, t) {
      if (status === 'ended') return t('statusEnded');
      if (status === 'active') return t('statusActive');
      return t('statusOpen');
    }

    function decisionLabel(kind, t) {
      if (kind === 'accept') return t('decisionAccept');
      if (kind === 'reject') return t('decisionReject');
      if (kind === 'deliver') return t('decisionDeliver');
      if (kind === 'stop') return t('decisionStop');
      return kind || '';
    }

    function StatusChip(props) {
      return h('span', { className: 'dsh-along-chip', 'data-kind': props.kind }, props.label);
    }

    function userLabel(ticket, t) {
      return ticket.userName && ticket.userName !== ticket.userId ? ticket.userName : t('unknownUser');
    }

    function TicketCard(props) {
      const ticket = props.ticket;
      const t = props.t;
      const lang = props.lang;
      return h('button', { type: 'button', className: 'dsh-along-card', onClick: () => props.onOpen(ticket.id) },
        h('div', { className: 'dsh-along-card-top' },
          h(StatusChip, { kind: ticket.status, label: statusLabel(ticket.status, t) }),
          ticket.decisionKind === 'accept' || ticket.decisionKind === 'reject'
            ? h(StatusChip, { kind: ticket.decisionKind === 'reject' ? 'reject' : '', label: decisionLabel(ticket.decisionKind, t) })
            : null,
          h('span', { className: 'dsh-along-card-title' }, ticket.title || ticket.id),
          h('span', { className: 'dsh-along-time' }, t('initiatedAt') + ' ' + formatTime(ticket.createdAt, lang))),
        h('div', { className: 'dsh-along-row' },
          h('span', { className: 'dsh-along-row-label' }, t('reason')),
          h('p', { className: 'dsh-along-row-text' + (ticket.reasonText ? '' : ' dsh-along-row-text--muted') },
            ticket.reasonText ? excerpt(ticket.reasonText, 320) : t('noReason'))),
        h('div', { className: 'dsh-along-row' },
          h('span', { className: 'dsh-along-row-label' }, t('result')),
          h('p', { className: 'dsh-along-row-text' + (ticket.resultSummary ? '' : ' dsh-along-row-text--muted') },
            ticket.resultSummary ? excerpt(ticket.resultSummary, 360) : t('noResult'))),
        h('div', { className: 'dsh-along-detail-meta' },
          h('span', null, t('filterUser') + ': ' + userLabel(ticket, t)),
          h('span', null, t('goal') + ': ' + (ticket.goalTitle || ticket.goalId || t('noGoal'))),
          ticket.requestId ? h('span', null, t('requestId') + ': ' + ticket.requestId) : null,
          ticket.workerSessionId ? h('span', null, t('worker') + ': ' + ticket.workerSessionId) : null));
    }

    function KeyValues(props) {
      const rows = (props.rows || []).filter((row) => row && row.value !== undefined && row.value !== null && row.value !== '');
      if (rows.length === 0) return null;
      return h('dl', { className: 'dsh-along-kv' },
        rows.map((row, index) => h(React.Fragment, { key: row.key + '-' + index },
          h('dt', null, row.key),
          h('dd', null, row.value))));
    }

    function CopyButton(props) {
      const [copied, setCopied] = React.useState(false);
      return h('button', {
        type: 'button',
        className: 'dsh-along-link',
        onClick: async () => {
          try {
            await navigator.clipboard.writeText(props.value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
          } catch (_err) {
            /* clipboard unavailable */
          }
        },
      }, copied ? props.t('copied') : props.t('copy'));
    }

    function DetailView(props) {
      const ticket = props.ticket;
      const t = props.t;
      const lang = props.lang;
      if (!ticket) return null;
      const audit = ticket.audit || {};
      const direction = audit.direction || null;
      const matches = Array.isArray(audit.matches) ? audit.matches : [];
      const assignments = Array.isArray(ticket.assignments) ? ticket.assignments : [];
      const report = assignments.length > 0 ? assignments[assignments.length - 1] : undefined;
      return h('div', null,
        h('div', { className: 'dsh-along-detail-head' },
          h('div', { style: { flex: 1, minWidth: 0 } },
            h('button', { type: 'button', className: 'dsh-along-link', onClick: props.onBack }, '← ' + t('back')),
            h('h2', null, ticket.title || ticket.id),
            h('div', { className: 'dsh-along-detail-meta' },
              h(StatusChip, { kind: ticket.status, label: statusLabel(ticket.status, t) }),
              ticket.decisionKind ? h('span', null, decisionLabel(ticket.decisionKind, t)) : null,
              h('span', null, t('initiatedAt') + ': ' + formatTime(ticket.createdAt, lang)),
              ticket.endedAt ? h('span', null, t('endedAt') + ': ' + formatTime(ticket.endedAt, lang)) : null))),

        h('section', { className: 'dsh-along-section' },
          h('h3', null, t('request')),
          h(KeyValues, { rows: [
            { key: t('initiatedAt'), value: formatTime(ticket.triggerAt || ticket.createdAt, lang) },
            { key: t('source'), value: ticket.source },
            { key: t('sender'), value: ticket.sender === ticket.userId ? userLabel(ticket, t) : ticket.sender },
            { key: t('via'), value: [ticket.via, ticket.addressed].filter(Boolean).join(' / ') },
            { key: t('requestId'), value: ticket.requestId },
            { key: t('filterUser'), value: userLabel(ticket, t) },
            { key: t('goal'), value: ticket.goalTitle || ticket.goalId },
            { key: t('scope'), value: [ticket.scopeKind, ticket.message ? excerpt(ticket.message, 240) : ''].filter(Boolean).join(' · ') },
          ] }),
          h('pre', { className: 'dsh-along-pre' }, ticket.triggerText || t('noTrigger'))),

        h('section', { className: 'dsh-along-section' },
          h('h3', null, t('evaluation')),
          h(KeyValues, { rows: [
            { key: t('at'), value: formatTime(ticket.decisionAt, lang) },
            { key: t('strength'), value: ticket.mandate && ticket.mandate.strength ? ticket.mandate.strength : ticket.strength },
            { key: t('policy'), value: ticket.policyVersion },
            { key: t('scope'), value: ticket.mandate && ticket.mandate.scope ? ticket.mandate.scope : '' },
          ] }),
          (ticket.reasons || []).length > 0
            ? h('ul', { className: 'dsh-along-reason' }, ticket.reasons.map((item, index) => h('li', { key: index },
              item.code ? h('span', { className: 'dsh-along-code' }, '[' + item.code + ']') : null,
              item.text || item.code)))
            : h('p', { className: 'dsh-along-hint' }, t('noReason')),
          matches.length > 0
            ? h('div', { style: { marginTop: 10 } },
              h('div', { className: 'dsh-along-hint', style: { marginBottom: 4 } }, t('rules')),
              h('ul', { className: 'dsh-along-rules' }, matches.map((match, index) => h('li', { className: 'dsh-along-rule', key: index },
                typeof match === 'object' && match !== null
                  ? String(match.rule_id || match.ruleId || JSON.stringify(match))
                  : String(match)))))
            : null,
          direction
            ? h(KeyValues, { rows: [
              { key: t('direction'), value: String(direction.implementation_requested === true ? 'implementation_requested' : direction.implementation_requested === false ? 'no implementation' : '') },
              { key: t('intent'), value: excerpt(String(direction.evidence || audit.intentEvidence || ''), 600) },
            ] })
            : null),

        h('section', { className: 'dsh-along-section' },
          h('h3', null, t('execution')),
          h(KeyValues, { rows: [
            { key: t('worker'), value: h('span', null, ticket.workerSessionId, ticket.workerSessionId ? h(CopyButton, { value: ticket.workerSessionId, t }) : null) },
            { key: t('master'), value: ticket.masterSessionId },
            { key: t('directory'), value: ticket.directory },
            { key: t('assignments'), value: assignments.length + '' },
          ] }),
          assignments.length > 0
            ? assignments.map((assignment, index) => h('div', { key: assignment.id || index, style: { marginTop: 8 } },
              h(KeyValues, { rows: [
                { key: t('assignment'), value: '#' + (index + 1) + ' · ' + assignment.state },
                { key: t('createdAt'), value: formatTime(assignment.createdAt, lang) },
                { key: t('startedAt'), value: formatTime(assignment.startedAt, lang) },
                { key: t('endedAt'), value: formatTime(assignment.endedAt, lang) },
                { key: t('reportState'), value: assignment.reportState ? assignment.reportState + ' · ' + formatTime(assignment.reportAt, lang) : '' },
              ] }),
              assignment.reportSummary
                ? h('pre', { className: 'dsh-along-pre' }, assignment.reportSummary)
                : null))
            : h('p', { className: 'dsh-along-hint' }, t('noResult'))),

        h('section', { className: 'dsh-along-section' },
          h('h3', null, t('result')),
          h(KeyValues, { rows: [
            { key: t('outcome'), value: ticket.outcome },
            { key: t('endedBy'), value: ticket.endedBy },
            { key: t('endedAt'), value: formatTime(ticket.endedAt, lang) },
          ] }),
          report && report.reportSummary
            ? h('pre', { className: 'dsh-along-pre' }, report.reportSummary)
            : h('p', { className: 'dsh-along-hint' }, t('noResult'))));
    }

    function AlongPanel(props) {
      const t = props.t;
      const lang = React.useMemo(() => languageOf(activeLocale(props.locale)), [props.locale]);
      const [data, setData] = React.useState(null);
      const [error, setError] = React.useState(null);
      const [busy, setBusy] = React.useState(true);
      const [filter, setFilter] = React.useState('all');
      const [userFilter, setUserFilter] = React.useState('');
      const [goalFilter, setGoalFilter] = React.useState('');
      const [detail, setDetail] = React.useState(null);
      const [detailBusy, setDetailBusy] = React.useState(false);
      const [detailError, setDetailError] = React.useState(null);

      const load = React.useCallback(async () => {
        setBusy(true);
        try {
          const response = await fetch(API + '/state', { headers: { accept: 'application/json' } });
          const payload = await response.json();
          if (payload && payload.ok === true) {
            setData(payload.state);
            setError(null);
          } else {
            setError(payload && payload.error ? payload.error : { code: 'unknown', message: t('loadFailed') });
          }
        } catch (failure) {
          setError({ code: 'network', message: failure instanceof Error ? failure.message : String(failure) });
        } finally {
          setBusy(false);
        }
      }, [t]);

      React.useEffect(() => { void load(); }, [load]);
      React.useEffect(() => {
        const timer = setInterval(() => { void load(); }, REFRESH_MS);
        return () => clearInterval(timer);
      }, [load]);

      const openTicket = React.useCallback(async (id) => {
        setDetail({ id });
        setDetailBusy(true);
        setDetailError(null);
        try {
          const response = await fetch(API + '/ticket?id=' + encodeURIComponent(id), { headers: { accept: 'application/json' } });
          const payload = await response.json();
          if (payload && payload.ok === true) setDetail(payload.ticket);
          else setDetailError(payload && payload.error ? payload.error : { code: 'unknown', message: t('loadFailed') });
        } catch (failure) {
          setDetailError({ code: 'network', message: failure instanceof Error ? failure.message : String(failure) });
        } finally {
          setDetailBusy(false);
        }
      }, [t]);

      function closeDetail() {
        setDetail(null);
        setDetailError(null);
        setDetailBusy(false);
      }

      const tickets = data && Array.isArray(data.tickets) ? data.tickets : [];
      const counts = data && data.counts ? data.counts : { open: 0, active: 0, ended: 0 };
      const userKey = (ticket) => JSON.stringify([ticket.userId || '']);
      const goalKey = (ticket) => JSON.stringify([ticket.userId || '', ticket.goalId || '', ticket.goalId ? '' : ticket.goalTitle || '']);
      const users = new Map();
      const goals = new Map();
      for (const ticket of tickets) {
        const user = userKey(ticket);
        if (!users.has(user)) users.set(user, userLabel(ticket, t));
        if (userFilter && user !== userFilter) continue;

        const goal = goalKey(ticket);
        if (!goals.has(goal)) goals.set(goal,
          (ticket.goalTitle || ticket.goalId || t('noGoal')) + (!userFilter && ticket.userId ? ' · ' + userLabel(ticket, t) : '')
          + (ticket.goalId && ticket.goalTitle ? ' · ' + ticket.goalId : ''));
      }
      const selectedGoal = goals.has(goalFilter) ? goalFilter : '';
      React.useEffect(() => {
        if (goalFilter && !selectedGoal) setGoalFilter('');
      }, [goalFilter, selectedGoal]);

      const visible = tickets.filter((ticket) =>
        (filter === 'all' || ticket.status === filter)
        && (!userFilter || userKey(ticket) === userFilter)
        && (!selectedGoal || goalKey(ticket) === selectedGoal));

      const errorText = (() => {
        if (!error) return '';
        if (error.code === 'state-unconfigured') return t('unconfigured');
        if (error.code === 'db-missing') return t('dbMissing', { path: error.details && error.details.path ? error.details.path : '' });
        if (error.code === 'sqlite-missing') return t('sqliteMissing', { path: error.details && error.details.path ? error.details.path : '' });
        return t('loadFailed') + (error.message ? '：' + error.message : '');
      })();

      const header = h('div', { className: 'dsh-along-header' },
        h('span', { className: 'dsh-along-mark' }, alongGlyph(26)),
        h('div', { className: 'dsh-along-heading' },
          h('h1', { className: 'dsh-along-title' }, t('title')),
          h('p', { className: 'dsh-along-subtitle' }, t('subtitle')),
          h('div', { className: 'dsh-along-counts' },
            h('span', { className: 'dsh-along-count' }, t('countAll', { n: tickets.length })),
            h('span', { className: 'dsh-along-count' }, t('filterOpen') + ' ' + counts.open),
            h('span', { className: 'dsh-along-count' }, t('filterActive') + ' ' + counts.active),
            h('span', { className: 'dsh-along-count' }, t('filterEnded') + ' ' + counts.ended))),
        h('div', { className: 'dsh-along-head-actions' },
          h('button', { type: 'button', className: 'dsh-along-button', onClick: () => void load(), disabled: busy },
            busy ? t('loading') : t('refresh'))));

      const identityFilters = h('div', { className: 'dsh-along-toolbar' },
        h('label', { className: 'dsh-along-select-label' },
          h('span', { className: 'dsh-along-select-caption' }, t('filterUser')),
          h('select', { className: 'dsh-along-select', 'aria-label': t('filterUser'), value: userFilter,
            onChange: (event) => setUserFilter(event.target.value) },
          h('option', { value: '' }, t('allUsers')),
          Array.from(users, ([value, label]) => h('option', { key: value, value }, label)))),
        h('label', { className: 'dsh-along-select-label' },
          h('span', { className: 'dsh-along-select-caption' }, t('filterGoal')),
          h('select', { className: 'dsh-along-select', 'aria-label': t('filterGoal'), value: selectedGoal,
            onChange: (event) => setGoalFilter(event.target.value) },
          h('option', { value: '' }, t('allGoals')),
          Array.from(goals, ([value, label]) => h('option', { key: value, value }, label)))),
        h('span', { className: 'dsh-along-matching', role: 'status' }, t('filteredCount', { n: visible.length })));

      const toolbar = h('div', { className: 'dsh-along-toolbar' },
        ['all', 'open', 'active', 'ended'].map((id) => h('button', {
          key: id, type: 'button', className: 'dsh-along-filter', 'data-active': String(filter === id),
          onClick: () => setFilter(id),
        }, id === 'all' ? t('filterAll') : id === 'open' ? t('filterOpen') : id === 'active' ? t('filterActive') : t('filterEnded'))));

      const list = visible.length > 0
        ? h('div', { className: 'dsh-along-list' }, visible.map((ticket) => h(TicketCard, {
          key: ticket.id, ticket, t, lang, onOpen: (id) => void openTicket(id),
        })))
        : h('div', { className: 'dsh-along-empty' },
          h('div', null, t(tickets.length === 0 ? 'empty' : 'noMatches')),
          h('div', { className: 'dsh-along-hint', style: { marginTop: 6 } }, tickets.length === 0 ? t('emptyHint') : t('noMatchesHint')));

      const detailView = detailBusy
        ? h('p', { className: 'dsh-along-hint' }, t('loading'))
        : detailError
          ? h('div', { className: 'dsh-along-error' }, t('loadFailed') + (detailError.message ? '：' + detailError.message : ''))
          : h(DetailView, { ticket: detail, t, lang, onBack: closeDetail });

      const body = h('div', { className: 'dsh-along-body' },
        errorText ? h('div', { className: 'dsh-along-error' }, errorText) : null,
        detail ? detailView : h('div', null, identityFilters, toolbar, list));

      const footer = data && data.generatedAt
        ? h('div', { className: 'dsh-along-footer' },
          h('span', null, t('generated', { time: formatTime(data.generatedAt, lang) })),
          data.database ? h('span', null, data.database) : null)
        : null;

      return h('div', { className: 'dsh-along-root' },
        h('style', { dangerouslySetInnerHTML: { __html: CSS } }),
        header,
        body,
        footer);
    }

    function versionLogDescriptor() {
      return {
        id: '@local/along-tickets',
        title: { zh: 'Along 工单', en: 'Along Tickets' },
        noteTitle: { zh: 'Along 工单版本记录', en: 'Along Tickets version log' },
        version: VERSION,
        entries: [
          {
            version: '1.2.2',
            at: '2026-11-29T22:12+08:00',
            source: 'external',
            sourceName: 'Codex',
            points: {
              zh: ['用户筛选、工单卡片与详情显示 Along 账号的当前昵称，历史工单随改名更新。'],
              en: ['User filters, cards, and details show the current Along nickname for past and new tickets.'],
            },
          },
          {
            version: '1.2.1',
            at: '2026-11-29T19:57+08:00',
            source: 'external',
            sourceName: 'Codex',
            points: {
              zh: ['从已应用的目标创建结果关联创建工单，按目标筛选时包含创建过程；严格核对目标所属用户。'],
              en: ['Link goal-creation tickets through applied results so goal filtering includes creation, with strict owner matching.'],
            },
          },
          {
            version: '1.2.0',
            at: '2026-11-29T19:43+08:00',
            source: 'external',
            sourceName: 'Codex',
            points: {
              zh: ['新增用户和目标下拉筛选，均可选择全部；与状态筛选取交集。', '列表显示用户与目标，筛选无结果时给出明确提示；兼容旧工单及当前绑定用户事件。'],
              en: ['Added user and goal dropdowns with All options; both intersect with the status filter.', 'Cards show the user and goal, with a clear empty result message and support for legacy and bound-user events.'],
            },
          },
          {
            version: '1.1.0',
            at: '2026-11-16T21:40+08:00',
            source: 'harness',
            points: {
              zh: [
                '工单卡片与详情明确写出「发起时间」：卡片右上角显示“发起时间 + 时间”，详情标题行与「来自 Along 的请求」也用“发起时间”标注。',
                '发起时间取工单的 createdAt（请求由此发起）；请求小节在触发器时间缺失时回退到工单创建时间。',
              ],
              en: [
                'Ticket cards and details now state the initiation time explicitly: the card label reads "Initiated <time>", and the detail header plus the "Request from Along" section use "Initiated".',
                'The initiation time comes from the ticket createdAt (when the request started); the request section falls back to the ticket creation time when no trigger time is recorded.',
              ],
            },
          },
          {
            version: '1.0.0',
            at: '2026-11-14T21:40+08:00',
            source: 'harness',
            points: {
              zh: [
                '新增「Along 工单」侧边栏插件：只读展示 along-health Super Agent 运行时为每次 Along 请求生成的工单。',
                '每张工单展示编排原因（评估决定、原因文本、命中规则、授权强度）与结果（执行会话、执行报告、结束状态）。',
                'Host 半边通过 sqlite3 只读读取 orchestrator.sqlite，不写入 Along 数据；未配置 stateDir 或库缺失时面板给出提示。',
              ],
              en: [
                'Added the Along Tickets sidebar plugin: a read-only view of every ticket the along-health Super Agent runtime created for an Along request.',
                'Each ticket shows the orchestration reason (eval decision, reason text, matched rules, mandate strength) and the result (executor session, report, outcome).',
                'The Host half reads orchestrator.sqlite read-only through sqlite3 and never writes Along data; the panel explains a missing stateDir or database.',
              ],
            },
          },
        ],
      };
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => {
          const ids = new Set(['en', 'zh', 'zh-Hans', 'zh-CN', 'zh-TW']);
          try { for (const locale of ctx.locale.getSnapshot().locales) ids.add(locale.id); } catch (_err) { /* shipped ids */ }
          const disposers = [];
          for (const id of ids) {
            try { disposers.push(ctx.locale.register(NS, id, languageOf(id) === 'zh' ? DICTS.zh : DICTS.en)); } catch (_err) { /* already registered */ }
          }
          return () => disposers.reverse().forEach((dispose) => { try { dispose(); } catch (_err) { /* ignore */ } });
        }, 'along-tickets-locale');
        const t = ctx.locale.bind(NS);
        ctx.effect(() => {
          const descriptor = versionLogDescriptor();
          let handled = false;
          try {
            const service = ctx.get('pluginVersionLog');
            if (service && typeof service.register === 'function') { service.register(descriptor); handled = true; }
          } catch (_err) {
            handled = false;
          }
          if (!handled && typeof window !== 'undefined' && typeof window.__dshPluginVersionLogSink === 'function') {
            window.__dshPluginVersionLogSink(descriptor);
            handled = true;
          }
          if (!handled && typeof window !== 'undefined') {
            (window.__dshPluginVersionLogQueue || (window.__dshPluginVersionLogQueue = [])).push(descriptor);
          }
        }, 'along-tickets-version-log');
        const View = (slotProps) => h(AlongPanel, Object.assign({}, slotProps, { t, locale: ctx.locale }));
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, View));
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 9, label: () => t('title') }, (slotProps) => h(AlongIcon, slotProps)));
      },
    };
  },
});
