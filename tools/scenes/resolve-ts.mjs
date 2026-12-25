// node 로 packages/shared 의 .ts 를 바로 읽을 때, 확장자 없는 "./x" 를 "./x.ts" 로 찾는다(테스트 · 도구 전용).
import { registerHooks } from "node:module";
registerHooks({
  resolve(spec, ctx, next) {
    if (ctx.parentURL?.includes("/packages/shared/") && /^\.\.?\//.test(spec) && !/\.[a-z]+$/i.test(spec)) return next(spec + ".ts", ctx);
    return next(spec, ctx);
  },
});
