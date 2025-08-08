/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
/* tslint:disable */

import ContentContainer from '@/components/ContentContainer';
import {getYoutubeEmbedUrl, validateYoutubeUrl} from '@/lib/youtube';
import {useRef, useState, useEffect} from 'react';

// Whether to validate the input URL before attempting to generate content
const VALIDATE_INPUT_URL = true;

interface Recommendation {
  title: string;
  url: string;
  category: string;
}

// Helper function to load a shared state by ID
export default function App() {
  const [videoUrl, setVideoUrl] = useState('');
  const [learningGoal, setLearningGoal] = useState('Frontend Development');
  const [visualNotesMode, setVisualNotesMode] = useState(false);

  const [urlValidating, setUrlValidating] = useState(false); // State to track URL validation
  const [contentLoading, setContentLoading] = useState(false); // State to track content loading
  const [contentIsReady, setContentIsReady] = useState(false);

  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);

  // Reference to ContentContainer component for accessing its state
  const contentContainerRef = useRef<{
    getSpec: () => string;
    getCode: () => string;
  } | null>(null);

  // Counter to force ContentContainer re-mount even if the video URL hasn't changed
  const [reloadCounter, setReloadCounter] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Fetch recommendations on component mount
    fetch('/data/recommendations.json')
      .then((res) => res.json())
      .then((data) => setRecommendations(data))
      .catch((err) =>
        console.error('Failed to load recommendations:', err),
      );
  }, []);

  // Handle 'Enter' key press in the input field
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !urlValidating && !contentLoading) {
      handleSubmit();
    }
  };

  const handleSubmit = async () => {
    const inputValue = inputRef.current?.value.trim() || '';

    if (!inputValue) {
      inputRef.current?.focus();
      return;
    }

    // Prevent multiple clicks while validating
    if (urlValidating) return;

    setUrlValidating(true);
    setVideoUrl(''); // Clear previous video URL immediately
    setContentLoading(false); // Reset content loading state
    setContentIsReady(false); // Reset content ready state

    if (VALIDATE_INPUT_URL) {
      // Validate video URL
      const validationResult = await validateYoutubeUrl(inputValue);

      if (validationResult.isValid) {
        proceedWithVideo(inputValue);
      } else {
        alert(validationResult.error || 'Invalid YouTube URL');
        setUrlValidating(false);
      }
    } else {
      // If URL validation is disabled, proceed directly
      proceedWithVideo(inputValue);
    }
  };

  // Helper function to handle common operations after URL validation
  const proceedWithVideo = (url: string) => {
    setContentIsReady(false); // Reset readiness when new video is submitted
    setVideoUrl(url);
    // Incrementing the counter changes the 'key' prop on ContentContainer,
    // forcing it to re-mount and re-generate content
    setReloadCounter((c) => c + 1);
    setUrlValidating(false);
  };

  const handleAddToPortfolio = () => {
    const spec = contentContainerRef.current?.getSpec();
    const code = contentContainerRef.current?.getCode();
    if (spec && code) {
      // In a real app, this would save to a backend and generate a unique URL.
      // For this demo, we'll simulate it with an alert.
      alert(
        'Portfolio Feature (Demo)\n\n' +
          'Your generated app has been saved!\n\n' +
          "In a real-world scenario, you would get a shareable link to a public portfolio page showcasing this and other projects you've created. This helps you demonstrate practical, hands-on skills to employers, moving beyond simple certifications.",
      );
    } else {
      alert('Please generate an app before adding to your portfolio.');
    }
  };

  const handleStudyGroup = () => {
    alert(
      'Start a Study Group (Demo)\n\n' +
        'In a full application, this would create a dedicated discussion channel or forum thread for this video.\n\n' +
        'You and other learners could collaborate, ask questions, and solve the practical challenges together, building teamwork and communication skills.',
    );
  };

  // Callback function to handle loading state changes from ContentContainer
  const handleContentLoadingStateChange = (isLoading: boolean) => {
    setContentLoading(isLoading);
    if (!isLoading && videoUrl) {
      setContentIsReady(true);
    }
  };

  const handleRecommendationClick = (url: string) => {
    if (inputRef.current) {
      inputRef.current.value = url;
      handleSubmit();
    }
  };

  return (
    <>
      <main className="main-container">
        <div className="left-side">
          <h1 className="headline">Proof of Work Generator</h1>
          <p className="subtitle">
            Turn videos into portfolio projects with AI Coach Ace
          </p>
          <div className="input-container">
            <label htmlFor="learning-goal" className="input-label">
              What do you want to learn?
            </label>
            <input
              id="learning-goal"
              list="learning-goals"
              value={learningGoal}
              onChange={(e) => setLearningGoal(e.target.value)}
              className="youtube-input"
              disabled={urlValidating || contentLoading}
              placeholder="e.g., Frontend Development, or a custom topic"
            />
            <datalist id="learning-goals">
              <option value="Frontend Development" />
              <option value="UI/UX Design" />
              <option value="DevOps" />
              <option value="Cybersecurity" />
              <option value="Rwanda Tech Ecosystem" />
              <option value="General Learning" />
            </datalist>
          </div>
          <div className="input-container">
            <label htmlFor="youtube-url" className="input-label">
              Paste a URL from YouTube:
            </label>
            <input
              ref={inputRef}
              id="youtube-url"
              className="youtube-input"
              type="text"
              placeholder="https://www.youtube.com/watch?v=..."
              defaultValue=""
              disabled={urlValidating || contentLoading} // Disable input while validating or loading
              onKeyDown={handleKeyDown} // Add keydown handler
              onChange={() => {
                // Clear all content upon input change
                setVideoUrl('');
                setContentIsReady(false);
              }}
            />
          </div>

          <div className="button-container">
            <button
              onClick={handleSubmit}
              className="button-primary submit-button"
              disabled={urlValidating || contentLoading} // Disable button during validation or content loading
            >
              {urlValidating
                ? 'Validating...'
                : contentLoading
                ? 'Ace is thinking...'
                : 'Generate'}
            </button>
            <div className="mode-toggle">
              <input
                type="checkbox"
                id="visual-notes-mode"
                checked={visualNotesMode}
                onChange={(e) => setVisualNotesMode(e.target.checked)}
                disabled={urlValidating || contentLoading}
              />
              <label htmlFor="visual-notes-mode">Visual Notes</label>
            </div>
          </div>
          <div className="button-container secondary-buttons">
            <button
              onClick={handleAddToPortfolio}
              className="button-secondary"
              disabled={!contentIsReady}
              title="Save to your public portfolio to showcase to employers">
              Add to Portfolio
            </button>
            <button
              onClick={handleStudyGroup}
              className="button-secondary"
              disabled={!contentIsReady}
              title="Collaborate with other learners on this video">
              Start Study Group
            </button>
          </div>

          <div className="video-container">
            {videoUrl ? (
              <iframe
                className="video-iframe"
                src={getYoutubeEmbedUrl(videoUrl)}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen></iframe>
            ) : (
              <div className="video-placeholder">Video will appear here</div>
            )}
          </div>
        </div>

        <div className="right-side">
          <div className="content-area">
            {videoUrl ? (
              <ContentContainer
                key={reloadCounter}
                contentBasis={videoUrl}
                onLoadingStateChange={handleContentLoadingStateChange}
                learningGoal={learningGoal}
                visualNotesMode={visualNotesMode}
                ref={contentContainerRef}
              />
            ) : (
              <div className="content-placeholder recommendations">
                <h2 className="recommendations-title">Recommended Learning</h2>
                <p>
                  Don't know where to start? Try one of these videos on
                  in-demand topics.
                </p>
                <div className="recommendations-grid">
                  {recommendations.map((rec, index) => (
                    <div
                      key={index}
                      className="recommendation-card"
                      onClick={() => handleRecommendationClick(rec.url)}>
                      <div className="recommendation-category">
                        {rec.category}
                      </div>
                      <div className="recommendation-title">{rec.title}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      <style>{`
        .main-container {
          --color-headline: light-dark(#000, #fff);
          --color-subtitle: light-dark(#666, #c8c8c8);

          --color-video-container-background: light-dark(#f0f0f0, #f4f4f4);

          --color-video-placeholder-text: light-dark(#787878, #4d4d4d);

          --color-content-placeholder-border: light-dark(#ccc, #9a9b9c);
          --color-content-placeholder-text: light-dark(#787878, #f4f4f4);

          padding: 2rem;
          display: flex;
          gap: 2rem;
          height: 100vh;
          box-sizing: border-box;
          overflow: hidden;

          @media (max-width: 768px) {
            flex-direction: column;
            padding: 2.25rem 1.5rem 1.5rem;
            gap: 1rem;
            height: auto;
            overflow: visible;
          }
        }

        .left-side {
          width: 40%;
          height: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 1rem;
          overflow-y: auto;
          scrollbar-width: none; /* Firefox */
          -ms-overflow-style: none; /* IE and Edge */

          @media (max-width: 768px) {
            width: 100%;
            height: auto;
            overflow: visible;
          }
        }

        .left-side::-webkit-scrollbar {
          display: none; /* Chrome, Safari, Opera */
        }

        .right-side {
          display: flex;
          flex-direction: column;
          flex: 1;
          gap: 1rem;
          height: 100%;

          @media (max-width: 768px) {
            height: auto;
          }
        }


        .headline {
          color: var(--color-headline);
          font-family: var(--font-display);
          font-size: 3.5rem;
          font-weight: 400;
          margin-top: 0.5rem;
          margin-bottom: 0;
          text-align: center;
          text-transform: uppercase;

          @media (max-width: 768px) {
            font-size: 2.625rem;
            margin-top: 0;
          }
        }

        .subtitle {
          color: var(--color-subtitle);
          font-size: 1.2rem;
          margin-top: -0.5rem;
          margin-bottom: 1rem;
          text-align: center;

          @media (max-width: 768px) {
            font-size: 0.875rem;
          }
        }

        .input-container {
          width: 100%;
        }

        .input-label {
          display: block;
          margin-bottom: 0.5rem;
        }

        .youtube-input, select.youtube-input {
          width: 100%;
          background-color: var(--color-background);
          border: 1px solid;
          border-color: var(--color-border);
          color: var(--color-text);
          border-radius: 4px;
          box-sizing: border-box;
          padding: 0.5rem;
          margin-bottom: 1rem;
        }

        .button-container {
          width: 100%;
          display: flex;
          gap: 0.5rem;
          align-items: center;
        }
        .secondary-buttons {
          margin-top: -0.5rem;
        }
        .secondary-buttons button {
          flex: 1;
        }
        
        .mode-toggle {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          margin-left: 1rem;
        }
        .mode-toggle label {
          cursor: pointer;
        }

        .submit-button {
          flex: 1;
        }

        .share-button {
          flex: 0.5;
        }

        .video-container {
          background-color: var(--color-video-container-background);
          border-radius: 8px;
          color: var(--color-video-placeholder-text);
          margin: 0.5rem 0;
          padding-top: 56.25%; /* 16:9 aspect ratio */
          position: relative;
          width: 100%;
        }

        .video-iframe {
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          border: none;
          border-radius: 8px;
        }

        .video-placeholder {
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .content-area {
          flex: 1;
          display: flex;
          flex-direction: column;
          max-height: 100%;

          @media (max-width: 768px) {
            max-height: 550px;
            min-height: 550px;
          }
        }

        .content-placeholder {
          align-items: center;
          border: 2px dashed var(--color-content-placeholder-border);
          border-radius: 8px;
          box-sizing: border-box;
          color: var(--color-content-placeholder-text);
          display: flex;
          flex-direction: column;
          font-size: 1.2rem;
          height: 100%;
          justify-content: center;
          padding: 2rem;
          width: 100%;
          text-align: center;

          @media (max-width: 768px) {
            min-height: inherit;
          }
        }
        .content-placeholder.recommendations {
          justify-content: flex-start;
        }
        .recommendations-title {
          font-family: var(--font-display);
          font-size: 2rem;
          font-weight: 400;
          margin-bottom: 0.5rem;
          color: var(--color-headline);
        }
        .recommendations-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 1rem;
          width: 100%;
          margin-top: 1.5rem;
        }
        .recommendation-card {
          border: 1px solid var(--color-border);
          border-radius: 8px;
          padding: 1rem;
          cursor: pointer;
          transition: transform 0.2s ease, box-shadow 0.2s ease;
          background: light-dark(#fff, #333);
        }
        .recommendation-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 4px 12px rgba(0,0,0,0.1);
          border-color: var(--color-accent);
        }
        .recommendation-category {
          font-size: 0.8rem;
          font-weight: bold;
          text-transform: uppercase;
          color: var(--color-accent);
          margin-bottom: 0.5rem;
        }
        .recommendation-title {
          font-size: 1rem;
          font-family: var(--font-secondary);
          color: var(--color-text);
        }
      `}</style>
    </>
  );
}