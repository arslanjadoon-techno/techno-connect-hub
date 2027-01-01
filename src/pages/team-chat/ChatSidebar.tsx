import ConversationList from "./sidebar/ConversationList";
import SearchBox from "./sidebar/SearchBox";

type ChatRecord = Record<string, any>;

interface ChatSidebarProps {
  conversationsHasMore?: boolean;
  conversationsLoading?: boolean;
  allConversationItems?: ChatRecord[];
  filteredItems?: ChatRecord[];
  loadError?: string;
  loading?: boolean;
  onLoadMoreConversations?: () => void;
  onLoadMoreUsers?: () => void;
  onRefresh?: () => void;
  onSelectBuddy: (item: ChatRecord) => void;
  onSelectGroup: (item: ChatRecord) => void;
  searchTerm?: string;
  searchLoading?: boolean;
  userSearchHasMore?: boolean;
  userSearchError?: string;
  selectedChat?: ChatRecord | null;
  currentUserId?: string;
  connectUrl?: string;
  setSearchTerm: (value: string) => void;
}

const EMPTY_LIST: ChatRecord[] = [];

export default function ChatSidebar({
  conversationsHasMore = false,
  conversationsLoading = false,
  allConversationItems = EMPTY_LIST,
  filteredItems = EMPTY_LIST,
  loadError,
  loading = false,
  onLoadMoreConversations,
  onLoadMoreUsers,
  onRefresh,
  onSelectBuddy,
  onSelectGroup,
  searchTerm = "",
  searchLoading = false,
  userSearchHasMore = false,
  userSearchError = "",
  selectedChat,
  currentUserId,
  connectUrl,
  setSearchTerm,
}: ChatSidebarProps) {
  return (
    <aside
      className={`grid h-full min-h-0 min-w-0 grid-cols-1 bg-card/20 md:border-r md:border-border/70 ${selectedChat ? "hidden md:grid" : "grid"}`}
    >
      <div className="flex min-h-0 min-w-0 flex-col bg-background/95">
        <SearchBox
          searchLoading={searchLoading}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
        />
        <ConversationList
          connectUrl={connectUrl}
          conversationsHasMore={conversationsHasMore}
          conversationsLoading={conversationsLoading}
          allConversationItems={allConversationItems}
          filteredItems={filteredItems}
          loadError={loadError}
          loading={loading}
          onLoadMoreConversations={onLoadMoreConversations}
          onLoadMoreUsers={onLoadMoreUsers}
          onRefresh={onRefresh}
          onSelectBuddy={onSelectBuddy}
          onSelectGroup={onSelectGroup}
          searchLoading={searchLoading}
          userSearchHasMore={userSearchHasMore}
          userSearchError={userSearchError}
          selectedChat={selectedChat}
          currentUserId={currentUserId}
        />
      </div>
    </aside>
  );
}
