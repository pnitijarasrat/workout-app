import { Component, createRef, type ReactNode } from 'react'
import { motion } from '../motion'
import { Unfold } from './Unfold'

type OpeningCardProps = {
  id: string
  name: string
  summary: string
  /** Shown beside the name. */
  aside?: ReactNode
  open: boolean
  onToggle: () => void
  children: ReactNode
}

/** A card that opens in place. It belongs in `OpeningCards`, which keeps it from jumping. */
export function OpeningCard({ id, name, summary, aside, open, onToggle, children }: OpeningCardProps) {
  return (
    <div className={open ? 'card opening open' : 'card opening'} data-card={id}>
      <h3>
        <button type="button" aria-expanded={open} onClick={onToggle}>
          <span className="name">{name}</span> <span className="summary">{summary}</span>
          {aside}
          <Chevron />
        </button>
      </h3>
      <Unfold open={open}>
        <div className="details">{children}</div>
      </Unfold>
    </div>
  )
}

export function Chevron() {
  return (
    <svg className="chevron" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M2.5 4.5 6 8l3.5-3.5" />
    </svg>
  )
}

type OpeningCardsProps = {
  openId: string | null
  /** Changes to bring the open card into view again. */
  scrollRequest?: number
  children: ReactNode
}

/** Room left around an opened card. */
const margin = 10

/**
 * Holds cards of which one is open at a time. As one opens and another closes, the opened card stays
 * where it is on screen, or glides just far enough to show all of it.
 *
 * A class, as only `getSnapshotBeforeUpdate` can tell where a card was before the page changed.
 */
export class OpeningCards extends Component<OpeningCardsProps> {
  private readonly root = createRef<HTMLDivElement>()
  private clock: Animation | null = null
  private frame = 0

  private get scroller() {
    return this.root.current!.closest('main')!
  }

  private find(id: string | null) {
    return id === null ? null : this.root.current!.querySelector<HTMLElement>(`[data-card="${CSS.escape(id)}"]`)
  }

  private topOf(card: HTMLElement) {
    return card.getBoundingClientRect().top - this.scroller.getBoundingClientRect().top
  }

  /** Where the card is to end up. */
  private restingTop(card: HTMLElement, top: number) {
    const panel = card.querySelector<HTMLElement>('.unfold')!
    const height = card.offsetHeight - panel.offsetHeight + panel.scrollHeight
    return Math.max(margin, Math.min(top, this.scroller.clientHeight - margin - height))
  }

  override componentDidMount() {
    const card = this.find(this.props.openId)
    if (card) this.scroller.scrollTop += this.topOf(card) - this.restingTop(card, this.topOf(card))
  }

  /** The top of the card to follow: the open one, or the one now closing. */
  override getSnapshotBeforeUpdate(previous: OpeningCardsProps) {
    const card = this.find(this.props.openId ?? previous.openId)
    return card && this.topOf(card)
  }

  override componentDidUpdate(previous: OpeningCardsProps, _: unknown, topBefore: number | null) {
    const { openId, scrollRequest } = this.props
    const card = this.find(openId ?? previous.openId)
    if (!card) return
    const start = topBefore ?? this.topOf(card)
    if (openId !== previous.openId || scrollRequest !== previous.scrollRequest) {
      this.glide(card, start, openId === null ? start : this.restingTop(card, start))
    } else if (openId !== null && !this.clock && start >= 0 && start < this.scroller.clientHeight) {
      // Something above it came or went.
      this.scroller.scrollTop += this.topOf(card) - start
    }
  }

  override componentWillUnmount() {
    this.stop()
  }

  private stop() {
    cancelAnimationFrame(this.frame)
    this.clock?.cancel()
    this.clock = null
  }

  private glide(card: HTMLElement, start: number, end: number) {
    this.stop()
    // It animates nothing, but runs in step with the panels.
    const clock = this.scroller.animate(null, motion())
    this.clock = clock
    const follow = () => {
      const progress = clock.effect!.getComputedTiming().progress ?? 1
      this.scroller.scrollTop += this.topOf(card) - (start + (end - start) * progress)
      if (progress < 1) this.frame = requestAnimationFrame(follow)
      else this.stop()
    }
    // Lands even if no frames are drawn, such as while the app is in the background.
    clock.onfinish = follow
    follow()
  }

  override render() {
    return <div ref={this.root}>{this.props.children}</div>
  }
}
