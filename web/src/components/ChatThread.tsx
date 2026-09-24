import type { MessageDto } from '../types.js';

interface ChatThreadProps {
  messages: MessageDto[];
  onButtonTap?: (id: string, label: string) => void;
  disabled?: boolean;
}

export function ChatThread({ messages, onButtonTap, disabled = false }: ChatThreadProps) {
  const lastOutboundIndex = messages.map((message) => message.direction).lastIndexOf('outbound');

  return (
    <div className="chat-thread">
      {messages.map((message, index) => (
        <div key={message.id} className={`bubble bubble-${message.direction}`}>
          <p>{message.body}</p>
          {onButtonTap !== undefined && index === lastOutboundIndex && message.meta?.buttons !== undefined ? (
            <div className="bubble-buttons">
              {message.meta.buttons.map((button) => (
                <button key={button.id} type="button" disabled={disabled} onClick={() => onButtonTap(button.id, button.label)}>
                  {button.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
