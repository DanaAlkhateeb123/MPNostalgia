using System.Collections.Concurrent;
using System.Threading.Channels;

namespace Nostalgia_MVC.Services;

/// <summary>Tells open auction pages that something changed. Messages carry only public facts.</summary>
public sealed class AuctionLiveFeed
{
    /// <summary>The auctions list page listens to every auction.</summary>
    public const int AllAuctions = 0;

    public sealed record Message(string Kind, int AuctionId, int Viewers = 0);

    private readonly ConcurrentDictionary<Guid, (int AuctionId, Channel<Message> Channel)> _listeners = new();

    public (Guid Id, ChannelReader<Message> Reader) Subscribe(int auctionId)
    {
        var channel = Channel.CreateBounded<Message>(new BoundedChannelOptions(32) { FullMode = BoundedChannelFullMode.DropOldest });
        var id = Guid.NewGuid();
        _listeners[id] = (auctionId, channel);
        AnnounceViewers(auctionId);
        return (id, channel.Reader);
    }

    public void Unsubscribe(Guid id)
    {
        if (_listeners.TryRemove(id, out var listener)) AnnounceViewers(listener.AuctionId);
    }

    public void AuctionChanged(int auctionId)
    {
        foreach (var listener in _listeners.Values.Where(l => l.AuctionId == auctionId || l.AuctionId == AllAuctions))
            listener.Channel.Writer.TryWrite(new Message("changed", auctionId));
    }

    private void AnnounceViewers(int auctionId)
    {
        if (auctionId == AllAuctions) return;
        var room = _listeners.Values.Where(l => l.AuctionId == auctionId).ToList();
        foreach (var listener in room) listener.Channel.Writer.TryWrite(new Message("viewers", auctionId, room.Count));
    }
}
