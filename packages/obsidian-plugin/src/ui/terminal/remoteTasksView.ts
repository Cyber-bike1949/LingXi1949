import type { WorkspaceLeaf } from 'obsidian';
import { ItemView, Modal, Notice, Setting } from 'obsidian';
import type TerminalPlugin from '../../main';

export const REMOTE_TASKS_VIEW_TYPE = 'termesh-remote-tasks';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Persistent read-only task snapshot view backed by an authenticated device connection. */
export class RemoteTasksView extends ItemView {
  private deviceId = '';
  private snapshotPath = '';
  private source: 'orchestrator' | 'mcp' = 'orchestrator';
  private busy = false;
  private stopConnectionWatch: (() => void) | null = null;
  private lastOrchestratorSnapshot: Record<string, unknown> | null = null;
  private lastSyncAt = '';
  private lastSnapshotSource = '';

  private readonly plugin: TerminalPlugin;

  constructor(leaf: WorkspaceLeaf, plugin: TerminalPlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string { return REMOTE_TASKS_VIEW_TYPE; }
  getDisplayText(): string { return '研发任务进度'; }
  getIcon(): string { return 'workflow'; }

  onOpen(): Promise<void> {
    this.contentEl.empty();
    this.contentEl.addClass('termesh-remote-tasks-view');
    this.contentEl.createEl('h2', { text: '研发任务进度' });
    this.contentEl.createEl('p', { text: '通过已配对设备连接读取任务状态镜像；任务执行及模型登录仍由控制端负责。' });
    const devices = this.plugin.getPairedDeviceStore().list();
    const connections = this.plugin.getDeviceConnectionManager();
    this.deviceId = devices.find(device => connections.isConnected(device.nodeId))?.nodeId ?? devices[0]?.nodeId ?? '';
    new Setting(this.contentEl).setName('被控设备').addDropdown(dropdown => {
      for (const device of devices) dropdown.addOption(device.nodeId, device.name);
      dropdown.setValue(this.deviceId).onChange(value => {
        this.deviceId = value;
        previousConnection = connections.status(value).state;
        this.lastSnapshotSource = '';
        this.lastOrchestratorSnapshot = null;
        this.lastSyncAt = '';
        this.snapshotPath = this.plugin.settings.orchestratorStatusPaths?.[value] ?? '';
        pathInput.setValue(this.snapshotPath);
      });
    });
    new Setting(this.contentEl).setName('数据类型').addDropdown(dropdown => {
      dropdown.addOption('orchestrator', '研发编排任务（推荐）');
      dropdown.addOption('mcp', 'Lingxi 远程命令记录（兼容）');
      dropdown.setValue(this.source).onChange(value => { this.source = value === 'mcp' ? 'mcp' : 'orchestrator'; });
    });
    const pathInput = { setValue: (_value: string) => {} };
    new Setting(this.contentEl).setName('状态镜像文件').setDesc('填写被控设备上的任务镜像绝对路径；项目配置中的 runtime.taskmirror.remotepath 与此处一致。').addText(text => {
      pathInput.setValue = value => { text.setValue(value); };
      this.snapshotPath = this.plugin.settings.orchestratorStatusPaths?.[this.deviceId] ?? '';
      text.setValue(this.snapshotPath);
      text.setPlaceholder('C:\\work\\lingxi\\orchestrator-status\\tasks.json').onChange(value => { this.snapshotPath = value.trim(); });
      text.inputEl.addEventListener('blur', () => {
        this.plugin.settings.orchestratorStatusPaths ??= {};
        this.plugin.settings.orchestratorStatusPaths[this.deviceId] = this.snapshotPath;
        void this.plugin.saveSettings();
      });
    });
    const results = this.contentEl.createDiv();
    let previousConnection = connections.status(this.deviceId).state;
    this.stopConnectionWatch?.();
    const subscription = connections.onDidChange(() => {
      const state = connections.status(this.deviceId).state;
      const reconnected = state === 'connected' && previousConnection !== 'connected';
      previousConnection = state;
      if (reconnected && this.snapshotPath && results.isConnected && !this.busy) void this.refresh(results, true);
    });
    this.stopConnectionWatch = () => { subscription.dispose(); };
    new Setting(this.contentEl).addButton(button => button.setButtonText('刷新任务').onClick(() => { void this.refresh(results); }));
    this.contentEl.createEl('p', { text: '此视图只读。服务断开或镜像时间过旧时，页面会保留时间戳供你判断，不会把旧状态当作实时成功。' });
    return Promise.resolve();
  }

  private async refresh(container: HTMLElement, recoverHistory = false): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const requestedSource = `${this.deviceId}\n${this.snapshotPath}\n${this.source}`;
    const requestedDevice = this.deviceId;
    const requestedPath = this.snapshotPath;
    container.empty();
    try {
      if (!this.deviceId || !this.snapshotPath.toLowerCase().endsWith('.json')) throw new Error('请选择被控设备并填写 JSON 镜像路径。');
      const connections = this.plugin.getDeviceConnectionManager();
      await connections.connect(this.deviceId);
      const result = await connections.createTransferPuller(requestedDevice, requestedPath).run();
      if (`${this.deviceId}\n${this.snapshotPath}\n${this.source}` !== requestedSource) return;
      if (!result.success) throw new Error(result.message);
      if (result.files.length !== 1 || result.files[0].data.length > 512 * 1024) throw new Error('任务记录格式或大小不正确。');
      const raw: unknown = JSON.parse(new TextDecoder().decode(result.files[0].data));
      const isOrchestrator = isRecord(raw) && raw.source === 'lingxi-orchestrator';
      if (this.source === 'orchestrator' && !isOrchestrator) throw new Error('该文件不是 LingXi 编排器任务镜像。');
      if (this.source === 'mcp' && isOrchestrator) throw new Error('请选择“研发编排任务”数据类型以查看此镜像。');
      if (this.source === 'orchestrator' && isRecord(raw)) {
        if (recoverHistory && this.lastSnapshotSource === requestedSource && this.lastOrchestratorSnapshot && Array.isArray(raw.tasks)) {
          const previousTasks: unknown[] = Array.isArray(this.lastOrchestratorSnapshot.tasks) ? this.lastOrchestratorSnapshot.tasks as unknown[] : [];
          for (const task of raw.tasks as unknown[]) {
            if (!isRecord(task) || !Array.isArray(task.events)) continue;
            const previous = previousTasks.find(item => isRecord(item) && item.id === task.id);
            if (!isRecord(previous) || !Array.isArray(previous.events)) continue;
            const prior: unknown[] = previous.events as unknown[];
            const latest: unknown[] = task.events as unknown[];
            const last = prior.at(-1);
            const cursor = isRecord(last) && typeof last.id === 'string' ? last.id : '';
            const taskId = typeof task.id === 'string' ? task.id : '';
            const recovered: unknown[] = [];
            if (cursor && !latest.some(event => isRecord(event) && event.id === cursor)) {
              if (!taskId || !Array.isArray(task.eventPages) || !task.eventPages.length) throw new Error('断线期间事件缺口尚未补齐。');
              for (const reference of [...task.eventPages as unknown[]].reverse()) {
                if (!isRecord(reference) || typeof reference.path !== 'string' || typeof reference.hash !== 'string') throw new Error('历史事件索引无效。');
                const page = await this.readHistoricalEvents(requestedDevice, reference.path, reference.hash, taskId);
                recovered.unshift(...page);
                if (page.some(event => isRecord(event) && event.id === cursor)) break;
              }
              if (!recovered.some(event => isRecord(event) && event.id === cursor)) throw new Error('断线期间事件缺口尚未补齐。');
            }
            const merged = new Map<string, unknown>();
            for (const event of [...prior, ...recovered, ...latest]) {
              if (!isRecord(event) || typeof event.id !== 'string') throw new Error('事件记录缺少事件 ID。');
              merged.set(event.id, event);
            }
            task.events = [...merged.values()];
          }
        }
        if (`${this.deviceId}\n${this.snapshotPath}\n${this.source}` !== requestedSource || !container.isConnected) return;
        this.lastSnapshotSource = requestedSource;
        this.lastOrchestratorSnapshot = raw;
        this.lastSyncAt = new Date().toISOString();
        this.renderOrchestratorSnapshot(container, raw);
        return;
      }
      if (!isRecord(raw) || !Array.isArray(raw.tasks)) throw new Error('任务记录格式不正确。');
      if ('updatedAt' in raw && typeof raw.updatedAt === 'string') container.createEl('p', { text: `记录时间：${raw.updatedAt}` });
      const tasks: unknown[] = raw.tasks;
      for (const task of tasks.slice(0, 30)) {
        if (!isRecord(task)) continue;
        const item = task;
        const value = (key: string): string => typeof item[key] === 'string' ? item[key] : '';
        const card = container.createEl('details');
        card.createEl('summary', { text: `${value('status')} · ${value('deviceId').slice(0, 12)} · ${value('action')} · ${value('target')}` });
        card.createEl('pre', { text: ['taskId', 'deviceId', 'sessionId', 'startedAt', 'updatedAt', 'stdout', 'stderr', 'error'].map(key => `${key}: ${value(key)}`).join('\n') });
      }
      if (!tasks.length) container.createEl('p', { text: '暂无任务记录。' });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (`${this.deviceId}\n${this.snapshotPath}\n${this.source}` !== requestedSource) return;
      container.empty();
      if (this.source === 'orchestrator' && this.lastSnapshotSource === requestedSource && this.lastOrchestratorSnapshot) {
        this.renderOrchestratorSnapshot(container, this.lastOrchestratorSnapshot);
        const notice = container.createEl('p', { text: `连接中断：${message} · 最近同步：${this.lastSyncAt || '未知'}` });
        notice.addClass('termesh-task-sync-warning');
        container.prepend(notice);
      } else container.createEl('p', { text: message });
    }
    finally { this.busy = false; }
  }

  private async readHistoricalEvents(deviceId: string, path: string, expectedHash: string, taskId: string): Promise<unknown[]> {
    if (!/^[a-f0-9]{64}$/.test(expectedHash)) throw new Error('历史事件索引无效。');
    const connections = this.plugin.getDeviceConnectionManager();
    const result = await connections.createTransferPuller(deviceId, path).run();
    if (!result.success) throw new Error(result.message);
    if (result.files.length !== 1 || result.files[0].data.length > 512 * 1024) throw new Error('历史事件文件大小或格式无效。');
    const bytes = Uint8Array.from(result.files[0].data);
    const digest = await crypto.subtle.digest('SHA-256', bytes.buffer);
    const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    if (hash !== expectedHash) throw new Error('历史事件文件哈希不匹配。');
    const page: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!isRecord(page) || page.source !== 'lingxi-orchestrator-events' || page.taskId !== taskId || !Array.isArray(page.events) || page.events.length > 100) throw new Error('历史事件任务或格式不匹配。');
    return page.events as unknown[];
  }

  private async previewApprovedDocument(deviceId: string, path: string, expectedHash: string): Promise<void> {
    if (!deviceId || deviceId !== this.deviceId || !path || !/^[a-f0-9]{64}$/.test(expectedHash)) {
      throw new Error('文档设备或审批哈希与当前连接不匹配。');
    }
    const connections = this.plugin.getDeviceConnectionManager();
    await connections.connect(deviceId);
    const result = await connections.createTransferPuller(deviceId, path).run();
    if (!result.success) throw new Error(result.message);
    if (result.files.length !== 1 || result.files[0].data.length > 100_000) throw new Error('文档格式或大小不正确。');
    const bytes = Uint8Array.from(result.files[0].data);
    const digest = await crypto.subtle.digest('SHA-256', bytes.buffer);
    const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    if (hash !== expectedHash) throw new Error('文档内容已变化，请重新审批。');
    const content = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const modal = new Modal(this.app);
    modal.titleEl.setText('已审批文档（只读）');
    modal.contentEl.createEl('p', { text: path });
    modal.contentEl.createEl('pre', { text: content, cls: 'termesh-approved-document-preview' });
    modal.open();
  }

  private renderOrchestratorSnapshot(container: HTMLElement, raw: Record<string, unknown>): void {
    const value = (item: unknown, key: string): unknown => item && typeof item === 'object' ? (item as Record<string, unknown>)[key] : undefined;
    const text = (item: unknown): string => typeof item === 'string' || typeof item === 'number' ? String(item) : '';
    const tasks = Array.isArray(raw.tasks) ? raw.tasks : [];
    container.empty();
    container.createEl('p', { text: `仓库：${text(raw.repository)} · 镜像更新：${text(raw.updatedAt)} · 本机同步：${this.lastSyncAt || '尚未同步'}` });
    const nodeLabels: Record<string, string> = {
      'prepare-worktree': '准备开发工作区', develop: 'AI 开发', 'git-verify': '提交与工作区校验',
      'prepare-test-worktree': '准备测试工作区', test: '独立测试', 'local-verify': '本地质量检查',
      ci: 'GitHub CI', e2e: '端到端测试', 'rc-build': '候选版本构建', rc: '候选门禁',
    };
    const stateLabels: Record<string, string> = {
      PENDING: '等待中', RUNNING: '执行中', SUCCEEDED: '成功', FAILED: '失败', UNKNOWN: '结果待核对',
      WAITING_QUOTA: '额度等待', WAITING_DEVICE: '等待设备', WAITING_APPROVAL: '等待审批', SKIPPED: '已跳过',
    };
    const taskStateLabels: Record<string, string> = {
      REQUIREMENT_APPROVED: '等待用例审批', TEST_CASES_APPROVED: '待启动', IMPLEMENTING: '执行中', WAITING_QUOTA: '等待额度恢复', LOCAL_VERIFYING: '本地验证中',
      CI_VERIFYING: 'CI 验证中', FIXING: '修复中', RC_BUILDING: '候选版本构建中',
      RC_READY: '候选版本就绪', BLOCKED_USER_DECISION: '需要人工处理', RELEASE_APPROVED: '已批准发布',
      RELEASE_TRIGGERED: '已触发发布', RELEASED: '已发布', USER_ACCEPTING: '等待用户验收', CANCELLED: '已取消',
    };
    for (const task of tasks) {
      const id = text(value(task, 'id'));
      const card = container.createEl('details');
      const summary = card.createEl('summary');
      const taskState = text(value(task, 'state'));
      summary.setText(`${id} · ${text(value(task, 'title'))} · ${taskStateLabels[taskState] ?? taskState}`);
      card.createEl('p', { text: `分支：${text(value(task, 'branch'))} · 更新：${text(value(task, 'updatedAt'))}` });
      const documents = value(task, 'documents');
      if (documents && typeof documents === 'object') {
        const section = card.createDiv({ cls: 'termesh-task-documents' });
        section.createEl('strong', { text: '已审批文档' });
        const fields: [string, string][] = [
          ['设备', 'deviceId'], ['需求路径', 'requirementPath'], ['需求 SHA256', 'requirementHash'],
          ['用例路径', 'testCasesPath'], ['用例 SHA256', 'testCasesHash'], ['审批时间', 'approvedAt'],
        ];
        for (const [label, key] of fields) {
          const item = text(value(documents, key));
          if (item) section.createEl('p', { text: `${label}：${item}` });
        }
        for (const [label, pathKey, hashKey] of [
          ['查看需求文档', 'requirementTransferPath', 'requirementHash'],
          ['查看测试用例', 'testCasesTransferPath', 'testCasesHash'],
        ]) {
          const path = text(value(documents, pathKey));
          const hash = text(value(documents, hashKey));
          if (!path || !hash) continue;
          const button = section.createEl('button', { text: label });
          const feedback = section.createEl('p', { attr: { role: 'status' } });
          button.addEventListener('click', event => {
            event.stopPropagation();
            feedback.setText('正在读取并验证审批文档…');
            button.disabled = true;
            void this.previewApprovedDocument(text(value(documents, 'deviceId')), path, hash)
              .then(() => { feedback.setText('审批哈希验证通过，已打开只读预览。'); })
              .catch(error => {
                const message = error instanceof Error ? error.message : String(error);
                feedback.setText(`文档预览失败：${message}`);
                new Notice(message);
              })
              .finally(() => { button.disabled = false; });
          });
        }
      }
      const nodes = value(task, 'nodes');
      if (Array.isArray(nodes)) {
        const list = card.createEl('ul');
        for (const node of nodes) {
          const kind = text(value(node, 'kind'));
          const state = text(value(node, 'state'));
          const data = value(node, 'data');
          const detail = value(data, 'sha') || value(data, 'deliverySha') || value(data, 'exitCode');
          list.createEl('li', { text: `${nodeLabels[kind] ?? kind}：${stateLabels[state] ?? state}${detail === undefined ? '' : ` · ${text(detail)}`}` });
        }
      }
      if (text(value(task, 'currentNode'))) card.createEl('p', { text: `当前阶段：${nodeLabels[text(value(task, 'currentNode'))] ?? text(value(task, 'currentNode'))}` });
      const testReport = value(task, 'testReport');
      if (testReport && typeof testReport === 'object') {
        const reportUrl = text(value(testReport, 'url'));
        const report = card.createDiv();
        report.createEl('strong', { text: '测试报告' });
        const results = text(value(testReport, 'results'));
        if (results) report.createEl('p', { text: results });
        if (reportUrl.startsWith('https://github.com/')) report.createEl('a', { text: '打开交接报告', attr: { href: reportUrl, target: '_blank', rel: 'noopener noreferrer' } });
      }
      const release = value(task, 'release');
      if (release && typeof release === 'object') {
        const releaseUrl = text(value(release, 'url'));
        const releaseLine = card.createEl('p');
        releaseLine.createEl('strong', { text: `正式发布：${text(value(release, 'tag')) || '已验证'}` });
        releaseLine.createEl('span', { text: ` · SHA ${text(value(release, 'sha')).slice(0, 12)}` });
        if (releaseUrl.startsWith('https://github.com/')) releaseLine.createEl('a', { text: '查看 release', attr: { href: releaseUrl, target: '_blank', rel: 'noopener noreferrer' } });
      }
      const workflows = value(task, 'workflows');
      if (Array.isArray(workflows) && workflows.length) {
        card.createEl('strong', { text: 'GitHub 工作流' });
        const list = card.createEl('ul');
        for (const workflow of workflows) {
          const item = list.createEl('li');
          const name = `${text(value(workflow, 'name'))} · ${text(value(workflow, 'conclusion') || value(workflow, 'status'))}`;
          const url = text(value(workflow, 'url'));
          if (url.startsWith('https://github.com/')) item.createEl('a', { text: name, attr: { href: url, target: '_blank', rel: 'noopener noreferrer' } });
          else item.setText(name);
        }
      }
      const artifacts = value(task, 'artifacts');
      if (Array.isArray(artifacts) && artifacts.length) card.createEl('p', { text: `构建制品：${artifacts.map(item => text(value(item, 'kind'))).filter(Boolean).join('、')}` });
      const rawEvents = value(task, 'events');
      const events: unknown[] = Array.isArray(rawEvents) ? rawEvents as unknown[] : [];
      if (events.length) {
        const history = card.createDiv({ cls: 'termesh-task-events' });
        const totalEvents = text(value(task, 'eventCount')) || String(events.length);
        history.createEl('h4', { text: `事件时间线（显示最近 ${events.length} 条 / 共 ${totalEvents} 条）` });
        if (value(task, 'eventsTruncated') === true) history.createEl('p', { text: '此设备镜像为控制文件大小仅包含最近 100 条事件。' });
        const toolbar = history.createDiv({ cls: 'termesh-task-events-toolbar' });
        const filter = toolbar.createEl('select', { attr: { 'aria-label': '事件类别' } });
        filter.createEl('option', { text: '全部事件', attr: { value: 'all' } });
        filter.createEl('option', { text: '阶段事件', attr: { value: 'stage' } });
        filter.createEl('option', { text: '异常事件', attr: { value: 'error' } });
        const search = toolbar.createEl('input', { attr: { type: 'search', placeholder: '搜索事件', 'aria-label': '搜索事件' } });
        const selectors = (label: string, key: string): HTMLSelectElement => {
          const select = toolbar.createEl('select', { attr: { 'aria-label': label } });
          select.createEl('option', { text: label + '：全部', attr: { value: '' } });
          const values = [...new Set(events.map(event => text(value(value(event, 'data'), key))).filter(Boolean))].sort();
          for (const item of values) select.createEl('option', { text: item, attr: { value: item } });
          select.createEl('option', { text: '未记录', attr: { value: '__missing__' } });
          return select;
        };
        const stageFilter = selectors('事件阶段', 'kind');
        const levelFilter = selectors('事件级别', 'level');
        const componentFilter = selectors('事件组件', 'component');
        const list = history.createDiv({ cls: 'termesh-task-events-list' });
        let visibleCount = 50;
        const renderEvents = (): void => {
          list.empty();
          const query = search.value.trim().toLowerCase();
          const visible = [...events].reverse().filter(item => {
            const type = text(value(item, 'type'));
            const data = value(item, 'data');
            for (const [select, key] of [[stageFilter, 'kind'], [levelFilter, 'level'], [componentFilter, 'component']] as const) {
              const actual = text(value(data, key));
              if (select.value === '__missing__' ? Boolean(actual) : select.value && select.value !== actual) return false;
            }
            const state = text(value(data, 'state'));
            const reason = text(value(data, 'reason'));
            const isError = /fail|error|blocked|unknown|timeout|denied/i.test(`${type} ${state} ${reason}`);
            const isStage = type.includes('NODE') || Boolean(value(data, 'kind'));
            if (filter.value === 'error' && !isError) return false;
            if (filter.value === 'stage' && !isStage) return false;
            return !query || JSON.stringify(item).toLowerCase().includes(query);
          });
          for (const item of visible.slice(0, visibleCount)) {
            const type = text(value(item, 'type')) || '事件';
            const date = text(value(item, 'createdAt'));
            const data = value(item, 'data');
            const durationMs = value(data, 'durationMs');
            const duration = typeof durationMs === 'number' ? `${(durationMs / 1000).toFixed(1)} 秒` : '';
            const summary = [type, text(value(data, 'kind')), text(value(data, 'state')), text(value(data, 'source')) || text(value(data, 'role')), duration, text(value(data, 'reason'))].filter(Boolean).join(' · ');
            const row = list.createEl('details', { cls: 'termesh-task-event' });
            row.createEl('summary', { text: `${date} · ${summary}` });
            const eventId = text(value(item, 'id'));
            if (eventId) row.createEl('p', { text: `事件 ID：${eventId}` });
            row.createEl('pre', { text: JSON.stringify(data ?? {}, null, 2) });
          }
          if (!visible.length) list.createEl('p', { text: '没有符合筛选条件的事件。' });
          else if (visible.length > visibleCount) {
            const more = list.createEl('button', { text: `加载更多（还有 ${visible.length - visibleCount} 条）` });
            more.addEventListener('click', () => { visibleCount += 50; renderEvents(); });
          }
        };
        for (const select of [stageFilter, levelFilter, componentFilter]) select.addEventListener('change', () => { visibleCount = 50; renderEvents(); });
        filter.addEventListener('change', () => { visibleCount = 50; renderEvents(); });
        search.addEventListener('input', () => { visibleCount = 50; renderEvents(); });
        renderEvents();
        const pageRefs = value(task, 'eventPages');
        if (Array.isArray(pageRefs) && pageRefs.length) {
          const remaining: unknown[] = [...pageRefs as unknown[]].reverse();
          const load = history.createEl('button', { text: '读取更早历史事件' });
          const feedback = history.createEl('p', { attr: { role: 'status' } });
          const selectedDevice = this.deviceId;
          load.addEventListener('click', () => {
            if (load.disabled) return;
            load.disabled = true;
            feedback.setText('正在读取历史事件…');
            void (async () => {
              const reference = remaining[0];
              const path = text(value(reference, 'path'));
              const expectedHash = text(value(reference, 'hash'));
              if (!path || !/^[a-f0-9]{64}$/.test(expectedHash)) throw new Error('历史事件索引无效。');
              const connections = this.plugin.getDeviceConnectionManager();
              await connections.connect(selectedDevice);
              const pageEvents = await this.readHistoricalEvents(selectedDevice, path, expectedHash, id);
              if (this.deviceId !== selectedDevice || !container.isConnected) return;
              const merged = new Map<string, unknown>();
              for (const event of [...pageEvents, ...events]) {
                const eventId = text(value(event, 'id'));
                if (!eventId) throw new Error('历史事件缺少事件 ID。');
                merged.set(eventId, event);
              }
              events.splice(0, events.length, ...merged.values());
              for (const [select, key] of [[stageFilter, 'kind'], [levelFilter, 'level'], [componentFilter, 'component']] as const) {
                const known = new Set(Array.from(select.options, option => option.value));
                for (const event of events) {
                  const item = text(value(value(event, 'data'), key));
                  if (item && !known.has(item)) {
                    select.createEl('option', { text: item, attr: { value: item } });
                    known.add(item);
                  }
                }
              }
              remaining.shift();
              visibleCount = 50;
              renderEvents();
              feedback.setText('已读取历史事件，当前共 ' + events.length + ' 条。');
              if (!remaining.length) load.setText('历史事件已全部读取');
            })().catch(error => { feedback.setText(error instanceof Error ? error.message : String(error)); })
              .finally(() => { load.disabled = !remaining.length; });
          });
        }
      }
    }
    if (!tasks.length) container.createEl('p', { text: '暂无研发任务。' });
  }

  onClose(): Promise<void> {
    this.stopConnectionWatch?.();
    this.stopConnectionWatch = null;
    this.contentEl.empty();
    return Promise.resolve();
  }
}
