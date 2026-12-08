'use strict';

window.AtlasZionAI = (() => {
  const hosted = ['9p307r8l8gqxk.cave.functorz-app.com', '9p307r8l8gqxk.villa.functorz-app.com'].includes(location.hostname);
  const discoveryOutputs = new Map([
    ['discovery-search', ['目录检索', 'terms']],
    ['MODELS_PROMPT', ['业务模型生成', 'models']],
    ['discovery-classify', ['目录分类', 'categories']]
  ]);

  async function generate(task, payload, callerSignal) {
    const signal = AbortSignal.any([callerSignal, AbortSignal.timeout(90000)]);
    const request = {task, ...payload};
    if (task === 'MODELS_PROMPT') request.classificationGuidance = '从用户使用产品时要完成的功能出发，按功能给数据分类，每一类列出支撑该功能的具体数据集和关键字段。禁止使用梳理研究对象、补齐关键数据等工作步骤作分类。公开目录没有对应表时仍写真实业务需求，由站点单独核对来源。';
    if (task === 'MODELS_PROMPT') {
      request.subtitle = (request.subtitle || '') + '（请分别覆盖上述各项用户功能，为每项列出数据分类、所需数据集与字段。）';
    }
    const contract = discoveryOutputs.get(task);
    for (let attempt = 0; ; attempt++) {
      signal.throwIfAborted();
      const data = await runTask(request, signal);
      const raw = typeof data === 'string' ? data.trim().replace(/^```(?:json)?\s*|\s*```$/gi, '') : data;
      let output;
      try {
        output = typeof raw === 'string' ? JSON.parse(raw) : raw;
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
      }
      if (output && typeof output === 'object' && !Array.isArray(output) &&
          (!contract || Array.isArray(output[contract[1]]))) return output;
      if (!contract) throw new Error('模型未返回有效的 JSON 对象，请重试。');
      const [stage, field] = contract;
      if (attempt) {
        const error = new Error(stage + '连续两次未返回有效的 ' + field + ' 列表，请重新检索分类或使用本地目录。');
        error.name = 'InvalidModelOutput';
        throw error;
      }
      request.outputGuidance = '上次响应未通过 JSON 校验。重新生成一个完整对象，顶层字段 ' + field +
        ' 为数组。所有条目放在同一个数组内，最后统一闭合。只输出 JSON，不附解释。';
      if (task === 'MODELS_PROMPT') request.outputGuidance += '本次只返回一个业务模型，模型含一至两个数据集。';
    }
  }

  async function runTask(request, signal) {
    const {id} = await window.atlasSms.authorized({op:'start',request:JSON.stringify(request)},signal);
    if (!id) throw new Error('Zion 未返回生成任务编号。');
    for (;;) {
      await new Promise(resolve => setTimeout(resolve, 1800));
      signal.throwIfAborted();
      const {run} = await window.atlasSms.authorized({op:'result',id},signal);
      if (run?.status === 'COMPLETED') return run.data;
      if (!['IN_PROGRESS','STREAMING','PENDING','QUEUED'].includes(run?.status)) {
        throw new Error('Zion 生成任务未完成，请重试。');
      }
    }
  }
  return {hosted, generate};
})();
