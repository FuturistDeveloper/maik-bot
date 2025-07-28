export interface ILoadBalancerMetrics {
    totalConsumers: number;
    activeConsumers: number;
    queueSize: number;
    totalMessagesProcessed: number;
    lastScaleAction: 'up' | 'down' | 'none';
    lastScaleTime: Date | null;
    uptime: number;
    dlqQueueSize?: number;
    dlqProcessedMessages?: number;
    dlqFailedMessages?: number;
}