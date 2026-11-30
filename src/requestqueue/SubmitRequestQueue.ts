import { Mcmodder } from "../Mcmodder";
import { McmodderConsole } from "../widget/logger/Console";
import type { Logger } from "../widget/logger/Logger";
import { WebRequestQueue } from "./WebRequestQueue";

export class SubmitRequestQueue extends WebRequestQueue<Record<string, never>, void> {
  constructor(
    parent: Mcmodder,
    id: string,
    maxConcurrent = 1,
    minInterval = 2000,
    logger: Logger = new McmodderConsole(),
  ) {
    super(parent, id, maxConcurrent, minInterval, logger);
  }

  protected override onCallback(
    /* _resp: GmResponseEvent<"text", unknown>, _index: number, _queue: AppRequest[] */
  ) {}
}
