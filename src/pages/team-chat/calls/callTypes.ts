export interface ChatParticipant {
  id?: string | number;
  userId?: string | number;
  user_id?: string | number;
  email?: string;
  name?: string;
}

export interface SelectedChat {
  type?: string;
  title?: string;
  subtitle?: string;
  raw?: ChatParticipant & { participants?: ChatParticipant[] };
}

export type CurrentUser = ChatParticipant;
