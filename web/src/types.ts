export type Settings = { theme: 'light' | 'dark' | 'system'; response_style: 'balanced' | 'concise' | 'detailed' };
export type User = { id: string; email: string; display_name: string; settings: Settings };
export type Conversation = { id: string; title: string; created_at: string; updated_at: string };
export type Message = { id: string; conversation_id: string; role: 'user' | 'assistant'; content: string; status: 'complete' | 'streaming' | 'cancelled' | 'error'; created_at: string };
export type Health = { status: string; llm_configured: boolean; model: string };
export type StreamEvent =
  | { event: 'start'; data: { user_message: Message; assistant_message: Message } }
  | { event: 'delta'; data: { text: string } }
  | { event: 'done'; data: { message: Message } }
  | { event: 'error'; data: { detail: string; message: Message } };
