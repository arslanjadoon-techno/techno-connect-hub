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
  participants?: ChatParticipant[];
  members?: ChatParticipant[];
  raw?: ChatParticipant & { participants?: ChatParticipant[]; members?: ChatParticipant[] };
}

export type CurrentUser = ChatParticipant;

export interface CallMediaControls {
  micEnabled: boolean;
  cameraEnabled: boolean;
  toggleMicrophone: () => void;
  toggleCamera: () => void;
}
