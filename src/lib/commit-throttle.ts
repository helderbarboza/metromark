/**
 * Coalesces rapid requests into at most one commit per interval. The last
 * request always commits.
 */
export class CommitThrottle {
  private timer: ReturnType<typeof setTimeout> | undefined
  private lastCommitAt = 0

  constructor(
    private readonly intervalMs: number,
    private readonly commit: () => void,
  ) {}

  request(): void {
    const elapsed = Date.now() - this.lastCommitAt
    if (elapsed >= this.intervalMs) {
      this.flush()
      return
    }
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.flush(), this.intervalMs - elapsed)
  }

  flush(): void {
    clearTimeout(this.timer)
    this.timer = undefined
    this.lastCommitAt = Date.now()
    this.commit()
  }

  cancel(): void {
    clearTimeout(this.timer)
    this.timer = undefined
  }
}
