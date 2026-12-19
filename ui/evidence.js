// Extractive lookup only. No generated answers, markup, or user-built regexes.
// An index always refers to the caller's array, including a filtered view.
const findEvidence = (() => {
  const fields = ["message", "check", "action", "data", "heading", "title"];
  const pivot =
    /反例|反驳|分歧|质疑|反对|推翻|改(?:变了?)?(?:主意|看法|方案|观点)|转折|改用|重新考虑|counter-?example|disagree|objection|changed? (?:my |our |the )?(?:mind|decision)|reconsider|instead of/i;
  const contrast =
    /但(?:是)?|然而|不过|反而|却|吃亏|抢视线|冲突|假如|如果|改成|相反|\b(?:but|however|instead|what if|conflict)\b/i;
  const decision = /更克制|我选|决定|最终|同意|采纳|改用|decided|chose|agree\b/i;
  const proposal =
    /建议|提议|推荐|我选|选择|保留|优先|采用|更好|更合适|更克制|应该|propos|recommend|suggest|prefer|choose|use\b/i;
  const risk =
    /风险|隐患|漏洞|淹没|失效|失败|报错|崩溃|丢失|出错|遗漏|误判|误以为|冲突|覆盖不足|吃亏|抢视线|\b(?:risk\w*|unsafe|fail\w*|crash\w*|hazards?|pitfalls?|regression|data loss|blind spots?)\b/i;
  const possible = /可能|容易|需要注意|小心|担心|\b(?:might|could|may|beware)\b/i;
  const verification =
    /验证|核验|核对|复测|校验|测试|检查|验收|断言|通过|退出码|\b(?:test\w*|verif\w*|validat\w*|checks?|assert\w*|unverified|untested)\b/i;
  const pending =
    /尚未|没验证|没测试|没核验|还没|仍未|有待|未(?:做|测|验|核|覆盖|运行|执行)|没有(?:做|测|验|核)|待(?:验|测|核)|下次要|未完成|\b(?:pending|unverified|untested|not yet|still need|not (?:been )?(?:run|verified|tested|checked))\b/i;

  function parse(raw) {
    if (typeof raw !== "string" || raw.length > 160) return null;
    const q = raw
      .trim()
      .replace(/[。？?!！]+$/, "")
      .trim();
    if (
      !q ||
      /^(?:搜索|查找|搜一下|搜|找一下|find|search|look up)$/i.test(q) ||
      /不要|无需|不用|不想|不查|不搜|不问|别|禁止|取消|停止|不需要|不必|帮我问|问问|(?:让|问)\s*(?:gemini|codex|antigravity)|联网|上网|发给|发送|上传|下载|转发|分享给|发布|执行|\b(?:never|no|not(?! (?:been )?(?:tested|verified|checked)\b)|don['’]?t|send|upload|share|publish|execute|ask|online)\b/i.test(
        q,
      )
    )
      return null;
    const search = q.match(
      /^(?:麻烦|请|帮我|给我|在(?:这段)?(?:记录|对话|讨论)(?:中|里)|please\s+)*(?:查找|搜索|搜一下|搜|找一下|find\b|search(?: for)?\b|look up\b)[\s:：]*(.+)$/i,
    );
    if (search) {
      const term = search[1].replace(/^[“「"']|[”」"']$/g, "").trim();
      return term ? { kind: "search", term } : null;
    }
    if (
      /为什么.{0,8}(?:改|换|变)|怎么.{0,6}改变|改主意|分歧|争议|争论点|不同意见|意见.{0,3}不一|反例|转折|反驳|谁说服|disagree|counter-?example|turning point|changed?.{0,12}(?:mind|decision)|why.{0,15}(?:change|switch)/i.test(
        q,
      )
    )
      return { kind: "turn" };
    if (
      /风险|隐患|盲点|有什么坑|会出什么问题|哪里会出错|需要注意什么|\b(?:risks?|hazards?|pitfalls?|blind spots?|what could go wrong)\b/i.test(
        q,
      )
    )
      return { kind: "risk" };
    if (
      /验证|核验|复测|检查过|测试过|怎么测|未测试|如何测试|哪些没测|验收|\b(?:verif\w*|test(?:ed|ing|s)?|untested|unverified|validat\w*|checked)\b/i.test(
        q,
      )
    )
      return { kind: "check", pendingOnly: pending.test(q) || /没(?:验|测|核)/.test(q) };
    return null;
  }

  function score(query, quote, context) {
    switch (query.kind) {
      case "search":
        return quote.toLowerCase().includes(query.term.toLowerCase()) ? 20 : 0;
      case "turn":
        return (
          8 * /反例|反驳|counter-?example|objection/i.test(quote) +
          12 * pivot.test(quote) +
          6 * pivot.test(context) +
          4 * contrast.test(quote) +
          2 * proposal.test(quote) +
          3 * decision.test(quote)
        );
      case "risk":
        if (/没有风险|无风险|风险已消除|no risks?/i.test(quote)) return 0;
        return risk.test(quote) ? 7 + 3 * possible.test(quote) + 2 * /可能|might|could|may/i.test(quote) : 0;
      case "check": {
        const open = pending.test(quote);
        if (query.pendingOnly && !open) return 0;
        if (!verification.test(quote) && !(open && verification.test(context))) return 0;
        return 6 + 8 * open + 2 * /通过|失败|测试|断言|passed|failed|tested/i.test(quote);
      }
    }
  }

  // Return only a literal slice. For a long line center the window on its match.
  function excerpt(line, query) {
    const limit = Math.max(96, (query.term?.length || 0) + 24);
    if (line.length <= limit) return line;
    const at =
      query.kind === "search"
        ? line.toLowerCase().indexOf(query.term.toLowerCase())
        : line.search(query.kind === "turn" ? pivot : query.kind === "risk" ? risk : verification);
    let start = Math.min(Math.max(at - 24, 0), line.length - limit);
    if (/[\uDC00-\uDFFF]/.test(line[start])) start--;
    return line
      .slice(start, start + limit)
      .replace(/[\uD800-\uDBFF]$/, "")
      .trim();
  }

  return (text, steps) => {
    const query = parse(text);
    if (!query) return null;
    const ranked = [];
    for (const [index, step] of (Array.isArray(steps) ? steps : []).entries()) {
      if (!step) continue;
      const context = [step.title, step.heading].filter((v) => typeof v === "string").join(" ");
      let best;
      for (const field of fields) {
        if (typeof step[field] !== "string") continue;
        for (const part of step[field].matchAll(
          query.kind === "search" ? /[^\r\n]+/g : /[^。！？!?\r\n]+[。！？!?]?/g,
        )) {
          const line = part[0].trim();
          if (!line) continue;
          const relevance = score(query, line, context);
          if (!relevance) continue;
          // A label such as “举出反例” provides context. Prefer the words of the objection.
          const isLabel = field === "title" || field === "heading";
          const weight = relevance + (field === "message" ? 5 : isLabel ? -14 : 2);
          if (!best || weight > best.weight) best = { index, field, quote: excerpt(line, query), weight };
        }
      }
      if (best) ranked.push(best);
    }
    ranked.sort((a, b) => b.weight - a.weight || a.index - b.index);
    const hits = [];
    const add = (row) => {
      if (!row || hits.some((h) => h.index === row.index || h.quote === row.quote) || hits.length >= 3) return;
      const { index, field, quote } = row;
      hits.push({ index, field, quote });
    };
    if (query.kind === "turn") {
      // A proposal alone is not a disagreement. When available, give the
      // adjacent proposals on either side of the challenge as context.
      const main = ranked.find(
        (r) => pivot.test(r.quote) || contrast.test(r.quote) || pivot.test(steps[r.index].title),
      );
      if (main) {
        add(main);
        for (const n of [main.index - 1, main.index + 1]) add(ranked.find((r) => r.index === n));
        for (const row of ranked) if (pivot.test(row.quote) || contrast.test(row.quote)) add(row);
      }
    } else {
      for (const row of ranked) add(row);
    }
    return { kind: query.kind, hits };
  };
})();
