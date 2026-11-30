package server

import (
	"context"
	"sync"
	"time"

	"hardware-weather/internal/collector"
)

// LiveSamplerFunc produces a LiveSnapshot on demand.
type LiveSamplerFunc func(ctx context.Context, now int64) collector.LiveSnapshot

// Broadcaster runs LiveSamplerFunc every interval only while >= 1 subscriber is connected.
type Broadcaster struct {
	sample   LiveSamplerFunc
	interval time.Duration
	mu       sync.Mutex
	subs     map[chan collector.LiveSnapshot]struct{}
	cancel   context.CancelFunc
}

// NewBroadcaster creates an on-demand SSE broadcaster.
func NewBroadcaster(sample LiveSamplerFunc, interval time.Duration) *Broadcaster {
	return &Broadcaster{
		sample:   sample,
		interval: interval,
		subs:     make(map[chan collector.LiveSnapshot]struct{}),
	}
}

// Subscribe registers a listener and starts the sampler loop if this is the first subscriber.
func (b *Broadcaster) Subscribe() (<-chan collector.LiveSnapshot, func()) {
	ch := make(chan collector.LiveSnapshot, 2)
	b.mu.Lock()
	b.subs[ch] = struct{}{}
	if len(b.subs) == 1 && b.cancel == nil {
		ctx, cancel := context.WithCancel(context.Background())
		b.cancel = cancel
		go b.runLoop(ctx)
	}
	b.mu.Unlock()

	unsub := func() {
		b.mu.Lock()
		if _, ok := b.subs[ch]; ok {
			delete(b.subs, ch)
			close(ch)
		}
		if len(b.subs) == 0 && b.cancel != nil {
			b.cancel()
			b.cancel = nil
		}
		b.mu.Unlock()
	}
	return ch, unsub
}

func (b *Broadcaster) runLoop(ctx context.Context) {
	// Prime baseline immediately, then emit on each tick.
	b.publish(ctx)
	ticker := time.NewTicker(b.interval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			b.publish(ctx)
		}
	}
}

func (b *Broadcaster) publish(ctx context.Context) {
	snap := b.sample(ctx, time.Now().Unix())
	b.mu.Lock()
	defer b.mu.Unlock()
	for ch := range b.subs {
		select {
		case ch <- snap:
		default:
			// Drop frame for slow client instead of blocking sampler.
		}
	}
}
