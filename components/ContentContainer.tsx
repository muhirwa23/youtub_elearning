/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
/* tslint:disable */

import {
  GoogleGenAI,
  Chat,
} from '@google/genai';
import Editor from '@monaco-editor/react';
import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {Tab, TabList, TabPanel, Tabs} from 'react-tabs';

import {parseJSON} from '@/lib/parse';
import {
  CHAT_SYSTEM_PROMPT,
  PROOF_OF_WORK_PROMPT,
  PROOF_OF_WORK_SCHEMA,
  SPEC_ADDENDUM,
  VISUAL_NOTES_PROMPT,
  VISUAL_NOTES_SCHEMA,
} from '@/lib/prompts';
import {generateText} from '@/lib/textGeneration';
import {getYouTubeVideoTitle} from '@/lib/youtube';

interface ContentContainerProps {
  contentBasis: string;
  onLoadingStateChange?: (isLoading: boolean) => void;
  learningGoal: string;
  visualNotesMode: boolean;
}

interface ProofOfWork {
  spec: string;
  challenge: string;
  narrative: string;
  rwandaChallenge?: string;
}

interface VisualNotesData {
  title: string;
  centralConcept: string;
  mainBranches: Array<{
    topic: string;
    subPoints: string[];
  }>;
  connections: Array<{
    from: string;
    to: string;
    description: string;
  }>;
  keyTerms: Array<{
    term: string;
    definition: string;
  }>;
}

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

type LoadingState = 'loading' | 'ready' | 'error';

// Export the ContentContainer component as a forwardRef component
export default forwardRef(function ContentContainer(
  {
    contentBasis,
    onLoadingStateChange,
    learningGoal,
    visualNotesMode,
  }: ContentContainerProps,
  ref,
) {
  const [spec, setSpec] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState('');
  const [narrative, setNarrative] = useState('');
  const [rwandaChallenge, setRwandaChallenge] = useState('');
  const [visualNotesData, setVisualNotesData] =
    useState<VisualNotesData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [loadingState, setLoadingState] = useState<LoadingState>('loading');
  const [loadingMessage, setLoadingMessage] = useState('Ace is analyzing...');

  const [activeTabIndex, setActiveTabIndex] = useState(0);

  // Chat state
  const [chat, setChat] = useState<Chat | null>(null);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [isChatting, setIsChatting] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const chatHistoryRef = useRef<HTMLDivElement>(null);

  // Expose methods to the parent component through ref
  useImperativeHandle(ref, () => ({
    getSpec: () => spec,
    getCode: () => code,
  }));

  // Helper function to generate proof-of-work from video
  const generateProofOfWork = async (
    videoUrl: string,
    goal: string,
  ): Promise<ProofOfWork> => {
    let prompt = PROOF_OF_WORK_PROMPT.replace('{{learningGoal}}', goal);

    if (goal === 'Rwanda Tech Ecosystem') {
      prompt +=
        '\nSince the user selected "Rwanda Tech Ecosystem", you MUST also include the "rwandaChallenge" field in your JSON response.';
    }

    const response = await generateText({
      modelName: 'gemini-2.5-flash',
      prompt: prompt,
      videoUrl: videoUrl,
      responseSchema: PROOF_OF_WORK_SCHEMA,
    });

    const parsed = parseJSON(response);

    return {
      spec: parsed.spec,
      challenge: parsed.challenge,
      narrative: parsed.narrative,
      rwandaChallenge: parsed.rwandaChallenge,
    };
  };

  // Helper function to generate code from content spec
  const generateCodeFromSpec = async (currentSpec: string): Promise<string> => {
    const fullSpec = currentSpec + SPEC_ADDENDUM;
    const codeResponse = await generateText({
      modelName: 'gemini-2.5-flash',
      prompt: fullSpec,
    });

    // The model sometimes wraps the code in ```html ... ```, let's parse that out.
    const htmlBlockRegex = /```html\s*([\s\S]*?)\s*```/;
    const match = codeResponse.match(htmlBlockRegex);
    if (match && match[1]) {
      return match[1].trim();
    }

    // Fallback to original parsing if the above fails
    return codeResponse;
  };

  // Propagate loading state changes as a boolean
  useEffect(() => {
    if (onLoadingStateChange) {
      onLoadingStateChange(loadingState === 'loading');
    }
  }, [loadingState, onLoadingStateChange]);

  // Main content generation logic
  useEffect(() => {
    // Scroll to the top of the chat history whenever it updates
    if (chatHistoryRef.current) {
      chatHistoryRef.current.scrollTop = chatHistoryRef.current.scrollHeight;
    }
  }, [chatHistory]);

  const initializeChat = async () => {
    try {
      setChatError(null);
      setChatHistory([]);
      const videoTitle = await getYouTubeVideoTitle(contentBasis);
      const ai = new GoogleGenAI({apiKey: process.env.API_KEY});
      const systemInstruction = CHAT_SYSTEM_PROMPT.replace(
        '{{videoTitle}}',
        videoTitle,
      ).replace('{{videoUrl}}', contentBasis);

      const chatSession = ai.chats.create({
        model: 'gemini-2.5-flash',
        config: {
          systemInstruction: systemInstruction,
        },
      });
      setChat(chatSession);

      // Let the bot send the first message to kick things off.
      setIsChatting(true);
      const response = await chatSession.sendMessage({
        message:
          'Hello Ace! Please introduce yourself and ask me an opening question about the video to get our conversation started.',
      });
      setIsChatting(false);

      if (response.text) {
        setChatHistory([{role: 'model', text: response.text}]);
      }
    } catch (err) {
      console.error('Failed to initialize chat:', err);
      setChatError('Could not start the AI chat session.');
    }
  };

  const handleSendMessage = async () => {
    if (!chat || isChatting || !chatInput.trim()) return;

    const message = chatInput.trim();
    const userMessage: ChatMessage = {role: 'user', text: message};
    setChatHistory((prev) => [...prev, userMessage]);
    setChatInput('');
    setIsChatting(true);
    setChatError(null);

    try {
      const response = await chat.sendMessage({message});
      if (response.text) {
        const modelMessage: ChatMessage = {role: 'model', text: response.text};
        setChatHistory((prev) => [...prev, modelMessage]);
      } else {
        throw new Error('Empty response from AI.');
      }
    } catch (err) {
      console.error('Chat error:', err);
      const errorMessage: ChatMessage = {
        role: 'model',
        text: 'Sorry, I ran into a problem. Please try your question again.',
      };
      setChatHistory((prev) => [...prev, errorMessage]);
      setChatError('Failed to get a response from the AI.');
    } finally {
      setIsChatting(false);
    }
  };

  useEffect(() => {
    async function generateContent() {
      try {
        // Reset states
        setLoadingState('loading');
        setError(null);
        setSpec('');
        setCode('');
        setChallenge('');
        setNarrative('');
        setRwandaChallenge('');
        setVisualNotesData(null);
        setChat(null);
        setChatHistory([]);
        setActiveTabIndex(0);

        if (visualNotesMode) {
          setLoadingMessage('Ace is creating visual notes...');
          const prompt = VISUAL_NOTES_PROMPT.replace(
            '{{learningGoal}}',
            learningGoal,
          );
          const generatedContent = await generateText({
            modelName: 'gemini-2.5-flash',
            prompt: prompt,
            videoUrl: contentBasis,
            responseSchema: VISUAL_NOTES_SCHEMA,
          });
          const parsedData = parseJSON(generatedContent);
          setVisualNotesData(parsedData);
        } else {
          setLoadingMessage('Ace is generating your proof of work...');
          const pow = await generateProofOfWork(contentBasis, learningGoal);
          setSpec(pow.spec);
          setChallenge(pow.challenge);
          setNarrative(pow.narrative);
          if (pow.rwandaChallenge) {
            setRwandaChallenge(pow.rwandaChallenge);
          }

          setLoadingMessage('Ace is coding the interactive app...');
          const generatedCode = await generateCodeFromSpec(pow.spec);
          setCode(generatedCode);
        }

        setLoadingState('ready');
        // Initialize the chat feature after content is ready
        initializeChat();
      } catch (err) {
        console.error('An error occurred generating content:', err);
        setError(
          err instanceof Error ? err.message : 'An unknown error occurred',
        );
        setLoadingState('error');
      }
    }

    generateContent();
  }, [contentBasis, learningGoal, visualNotesMode]);

  const handleDownload = () => {
    if (!code) {
      alert('No app code to download.');
      return;
    }

    const blob = new Blob([code], {type: 'text/html'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'proof-of-work-app.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const renderLoadingSpinner = () => (
    <div className="spinner-container">
      <div className="loading-spinner"></div>
      <p className="loading-text">{loadingMessage}</p>
    </div>
  );

  const renderErrorState = () => (
    <div className="error-container">
      <div className="error-icon">error</div>
      <h3 className="error-title">Error</h3>
      <p>{error || 'Something went wrong'}</p>
    </div>
  );

  const renderChatPanel = () => {
    return (
      <div className="chat-container">
        <div className="chat-history" ref={chatHistoryRef}>
          {chatHistory.map((msg, index) => (
            <div
              key={index}
              className={`chat-message-wrapper chat-message-${msg.role}`}>
              <div className={`chat-message`}>
                <p>{msg.text}</p>
              </div>
            </div>
          ))}
          {isChatting && chatHistory.length > 0 && (
            <div className="chat-message-wrapper chat-message-model">
              <div className="chat-message">
                <div className="typing-indicator">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              </div>
            </div>
          )}
          {!chat && !chatError && (
            <div className="chat-message-wrapper chat-message-model">
              <div className="chat-message">
                <p>Initializing chat...</p>
              </div>
            </div>
          )}
          {chatError && (
            <div className="chat-message-wrapper chat-message-model">
              <div className="chat-message error">{chatError}</div>
            </div>
          )}
        </div>
        <div className="chat-input-area">
          <textarea
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendMessage();
              }
            }}
            placeholder={
              chat ? 'Ask Ace a question...' : 'Chat is unavailable'
            }
            rows={2}
            disabled={!chat || isChatting}
          />
          <button
            onClick={handleSendMessage}
            disabled={!chat || isChatting || !chatInput.trim()}>
            Send
          </button>
        </div>
      </div>
    );
  };

  const renderVisualNotes = () => {
    if (!visualNotesData) return null;

    return (
      <div className="visual-notes-wrapper">
        <div className="visual-notes-container">
          <h2 className="visual-notes-main-title">{visualNotesData.title}</h2>
          <div className="mind-map">
            <div className="central-topic">
              <p>{visualNotesData.centralConcept}</p>
            </div>
            <div className="branches">
              {visualNotesData.mainBranches.map((branch, index) => (
                <div className="branch" key={index}>
                  <h3 className="branch-title">{branch.topic}</h3>
                  <ul className="sub-points">
                    {branch.subPoints.map((point, i) => (
                      <li key={i}>{point}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
          <div className="bottom-sections">
            {visualNotesData.connections?.length > 0 && (
              <div className="key-connections">
                <h3>Key Connections</h3>
                <ul>
                  {visualNotesData.connections.map((conn, i) => (
                    <li key={i}>
                      <strong>
                        {conn.from} &rarr; {conn.to}:
                      </strong>{' '}
                      {conn.description}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {visualNotesData.keyTerms?.length > 0 && (
              <div className="key-terms">
                <h3>Key Terms</h3>
                <dl>
                  {visualNotesData.keyTerms.map((term, i) => (
                    <React.Fragment key={i}>
                      <dt>{term.term}</dt>
                      <dd>{term.definition}</dd>
                    </React.Fragment>
                  ))}
                </dl>
              </div>
            )}
          </div>
        </div>
        <Tabs
          className="tabs-container chat-tab-container"
          onSelect={(index) => setActiveTabIndex(visualNotesMode ? index : -1)}>
          <TabList className="tab-list">
            <Tab className="tab-item" selectedClassName="selected-tab">
              AI Chat
            </Tab>
          </TabList>
          <div className="tab-panel-container">
            <TabPanel className="tab-panel" selectedClassName="selected-panel">
              {renderChatPanel()}
            </TabPanel>
          </div>
        </Tabs>
      </div>
    );
  };

  if (loadingState === 'loading') {
    return renderLoadingSpinner();
  }

  if (loadingState === 'error') {
    return renderErrorState();
  }

  if (visualNotesMode) {
    return renderVisualNotes();
  }

  return (
    <div className="content-wrapper">
      <button
        onClick={handleDownload}
        disabled={loadingState !== 'ready' || !code}
        title="Download as a self-contained HTML file"
        className="button-secondary download-button">
        <span className="material-symbols-outlined">download</span>
        Download App
      </button>

      <Tabs
        selectedIndex={activeTabIndex}
        onSelect={(index) => setActiveTabIndex(index)}
        className="tabs-container">
        <TabList className="tab-list">
          <Tab className="tab-item" selectedClassName="selected-tab">
            Rendered App
          </Tab>
          <Tab className="tab-item" selectedClassName="selected-tab">
            AI Chat
          </Tab>
          <Tab className="tab-item" selectedClassName="selected-tab">
            Code (HTML)
          </Tab>
          <Tab className="tab-item" selectedClassName="selected-tab">
            Spec
          </Tab>
          <Tab className="tab-item" selectedClassName="selected-tab">
            Challenge
          </Tab>
          <Tab className="tab-item" selectedClassName="selected-tab">
            Portfolio
          </Tab>
        </TabList>

        <div className="tab-panel-container">
          <TabPanel className="tab-panel" selectedClassName="selected-panel">
            {code ? (
              <iframe
                key={code} // Re-mount iframe when code changes
                srcDoc={code}
                className="render-iframe"
                title="rendered-html"
                sandbox="allow-scripts"
              />
            ) : (
              <div className="panel-placeholder">
                App rendering appears here.
              </div>
            )}
          </TabPanel>

          <TabPanel className="tab-panel" selectedClassName="selected-panel">
            {renderChatPanel()}
          </TabPanel>

          <TabPanel className="tab-panel" selectedClassName="selected-panel">
            <Editor
              height="100%"
              defaultLanguage="html"
              value={code}
              onChange={(value) => setCode(value || '')}
              theme="vs-dark"
              options={{
                minimap: {enabled: false},
                fontSize: 14,
                wordWrap: 'on',
              }}
            />
          </TabPanel>

          <TabPanel className="tab-panel" selectedClassName="selected-panel">
            <pre className="spec-pre">{spec}</pre>
          </TabPanel>

          <TabPanel className="tab-panel" selectedClassName="selected-panel">
            <div className="challenge-container">
              <h3>Your Practical Challenge</h3>
              <p>{challenge}</p>
              {rwandaChallenge && (
                <>
                  <h3 className="rwanda-challenge-title">
                    Local Context Challenge (Rwanda)
                  </h3>
                  <p>{rwandaChallenge}</p>
                </>
              )}
            </div>
          </TabPanel>

          <TabPanel className="tab-panel" selectedClassName="selected-panel">
            <div className="narrative-container">
              <h3>Your Portfolio Narrative (STAR Method)</h3>
              <p>{narrative}</p>
            </div>
          </TabPanel>
        </div>
      </Tabs>
      <style>{`
        .content-wrapper {
          border: 2px solid light-dark(#000, #fff);
          border-radius: 8px;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          height: 100%;
          overflow: hidden;
          position: relative;
        }
        .download-button {
          position: absolute;
          top: 6px;
          right: 8px;
          z-index: 10;
          display: flex;
          align-items: center;
          gap: 5px;
          padding: 4px 10px;
          font-size: 0.8rem;
        }
        .download-button .material-symbols-outlined {
           font-size: 1.125rem;
           font-variation-settings: 'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24;
        }
        
        .spinner-container, .error-container {
            align-items: center;
            color: #666;
            display: flex;
            flex-direction: column;
            height: 100%;
            justify-content: center;
            margin-top: -2.5rem;
            padding: 1rem;
            text-align: center;
        }
        .loading-spinner {
          animation: spin 1s ease-in-out infinite;
          border: 3px solid rgba(0, 0, 0, 0.1);
          border-radius: 50%;
          border-top-color: var(--color-accent);
          height: 60px;
          width: 60px;
        }
        @keyframes spin {
          to {
            transform: rotate(360deg);
          }
        }
        .loading-text {
            color: light-dark(#787878, #f4f4f4);
            font-size: 1.125rem;
            margin-top: 20px;
        }
        
        .error-container {
          color: var(--color-error);
        }
        .error-icon {
          font-family: var(--font-symbols);
          font-size: 5rem;
        }
        .error-title {
          font-size: 1.5rem;
          margin-bottom: 0.5rem;
        }

        /* Tabs styling */
        .tabs-container {
            display: flex;
            flex-direction: column;
            height: 100%;
        }
        .tab-list {
            list-style: none;
            padding: 0 12px;
            margin: 0;
            display: flex;
            border-bottom: 1px solid light-dark(#000, #fff);
            flex-shrink: 0;
            flex-wrap: wrap;
        }
        .tab-item {
            padding: 10px 16px;
            cursor: pointer;
            border-bottom: 2px solid transparent;
            margin-bottom: -1px;
            font-size: 14px;
        }
        .selected-tab {
          color: var(--color-accent);
          border-bottom: 2px solid var(--color-accent);
          font-weight: bold;
        }
        
        .tab-panel-container {
          flex-grow: 1;
          overflow: hidden;
          position: relative;
        }
        .tab-panel {
          display: none;
          height: 100%;
          width: 100%;
          overflow: auto;
          box-sizing: border-box;
        }
        .selected-panel {
          display: block;
        }
        
        .render-iframe {
          width: 100%;
          height: 100%;
          border: none;
        }
        .panel-placeholder {
          padding: 2rem;
          text-align: center;
        }

        .spec-pre, .lightweight-pre {
          white-space: pre-wrap;
          word-wrap: break-word;
          font-family: var(--font-secondary);
          line-height: 1.75;
          padding: 1rem 2rem;
        }
        
        .challenge-container, .narrative-container {
          padding: 1.5rem 2rem;
          line-height: 1.75;
        }
        .challenge-container h3, .narrative-container h3 {
          font-family: var(--font-display);
          font-weight: 400;
          margin-bottom: 0.5rem;
        }
        .rwanda-challenge-title {
           margin-top: 2rem;
           color: var(--color-accent);
        }

        /* Visual Notes Styling */
        .visual-notes-wrapper {
          height: 100%;
          display: flex;
          flex-direction: column;
        }
        .visual-notes-container {
          flex: 1;
          overflow-y: auto;
          padding: 2rem;
          border: 2px solid light-dark(#000, #fff);
          border-bottom: none;
          border-radius: 8px 8px 0 0;
          background: var(--color-background);
        }
        .chat-tab-container {
          flex-shrink: 0;
          height: 50%;
          max-height: 400px;
          border-top: 2px solid light-dark(#000, #fff);
        }
        .visual-notes-main-title {
          font-family: var(--font-display);
          text-align: center;
          font-size: 2rem;
          color: var(--color-accent);
          margin-bottom: 2rem;
        }
        .mind-map {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 2rem;
          margin-bottom: 2.5rem;
        }
        .central-topic {
          background: var(--color-accent);
          color: #fff;
          padding: 1.5rem;
          border-radius: 50%;
          width: 200px;
          height: 200px;
          display: flex;
          align-items: center;
          justify-content: center;
          text-align: center;
          font-size: 1.1rem;
          font-weight: bold;
          box-shadow: 0 5px 15px rgba(0,0,0,0.2);
          position: relative;
        }
        .branches {
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          gap: 1.5rem;
        }
        .branch {
          border: 1px solid var(--color-border);
          border-radius: 8px;
          padding: 1rem;
          width: 250px;
          background: light-dark(#f9f9f9, #333);
          transition: transform 0.2s, box-shadow 0.2s;
        }
        .branch:hover {
          transform: translateY(-5px);
          box-shadow: 0 4px 12px rgba(0,0,0,0.1);
        }
        .branch-title {
          color: var(--color-accent);
          font-family: var(--font-secondary);
          font-weight: bold;
          border-bottom: 1px solid var(--color-border);
          padding-bottom: 0.5rem;
          margin-bottom: 0.5rem;
        }
        .sub-points {
          list-style-type: '✓ ';
          padding-left: 1.2rem;
        }
        .sub-points li {
          margin-bottom: 0.5rem;
        }
        .bottom-sections {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 2rem;
          margin-top: 2rem;
          border-top: 1px solid var(--color-border);
          padding-top: 2rem;
        }
        .key-connections h3, .key-terms h3 {
          font-family: var(--font-display);
          font-weight: 400;
          margin-bottom: 1rem;
        }
        .key-connections ul {
          list-style: none;
          padding: 0;
        }
        .key-connections li {
          margin-bottom: 0.75rem;
        }
        .key-terms dl dt {
          font-weight: bold;
          margin-top: 0.75rem;
        }
        .key-terms dl dd {
          margin-left: 1rem;
          font-style: italic;
          color: var(--color-subtitle);
        }

        /* Chat Panel Styling */
        .chat-container {
          display: flex;
          flex-direction: column;
          height: 100%;
          background: var(--color-background);
        }
        .chat-history {
          flex-grow: 1;
          overflow-y: auto;
          padding: 1rem;
          display: flex;
          flex-direction: column;
          gap: 1rem;
        }
        .chat-message-wrapper {
          display: flex;
          max-width: 80%;
        }
        .chat-message-user {
          align-self: flex-end;
          margin-left: auto;
        }
        .chat-message-model {
          align-self: flex-start;
          margin-right: auto;
        }
        .chat-message {
          padding: 0.75rem 1rem;
          border-radius: 18px;
          line-height: 1.5;
          word-break: break-word;
        }
        .chat-message.error {
          background-color: light-dark(#ffebee, #4d0000);
          color: light-dark(#c62828, #ffcdd2);
        }
        .chat-message-user .chat-message {
          background-color: var(--color-accent);
          color: white;
          border-bottom-right-radius: 4px;
        }
        .chat-message-model .chat-message {
          background-color: light-dark(#f1f3f4, #3c4043);
          color: var(--color-text);
          border-bottom-left-radius: 4px;
        }
        .chat-message p {
          margin: 0;
        }
        .chat-input-area {
          display: flex;
          gap: 0.5rem;
          padding: 1rem;
          border-top: 1px solid var(--color-border);
          background: var(--color-background);
        }
        .chat-input-area textarea {
          flex-grow: 1;
          border-radius: 18px;
          padding: 0.75rem 1rem;
          resize: none;
          border: 1px solid var(--color-border);
          background-color: light-dark(#fff, #3c4043);
          font-family: inherit;
          font-size: 1rem;
        }
        .chat-input-area button {
          border-radius: 18px;
          border: none;
          background-color: var(--color-accent);
          color: white;
          padding: 0.5rem 1.5rem;
        }
        .chat-input-area button:disabled {
          opacity: 0.5;
          background-color: var(--color-accent);
          color: white;
        }

        .typing-indicator {
          display: flex;
          align-items: center;
          gap: 4px;
        }
        .typing-indicator span {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background-color: light-dark(#888, #bbb);
          animation: bounce 1.4s infinite ease-in-out both;
        }
        .typing-indicator span:nth-of-type(1) { animation-delay: -0.32s; }
        .typing-indicator span:nth-of-type(2) { animation-delay: -0.16s; }
        @keyframes bounce {
          0%, 80%, 100% { transform: scale(0); }
          40% { transform: scale(1.0); }
        }


        @media (max-width: 900px) {
          .bottom-sections {
            grid-template-columns: 1fr;
          }
        }
        @media (max-width: 768px) {
          .central-topic {
            width: 150px;
            height: 150px;
            padding: 1rem;
          }
        }
      `}</style>
    </div>
  );
});