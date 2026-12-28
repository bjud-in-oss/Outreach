import { describe, it, expect } from 'vitest';
import { stripLiveControlTags, extractTextFromServerContent } from '../engine/bidiLiveSessionHelper';
import { shouldResetIdleTimer } from '../engine/bidiLiveModelPolicy';

describe('TCK-082E1 Mekanisk Acceptans', () => {
  it('skall triangulera rensning i stripLiveControlTags', () => {
    expect(stripLiveControlTags('INGEN</s>')).toBe('INGEN');
    expect(stripLiveControlTags('<s>Hej <CTRL0>världen</S>')).toBe('Hej världen');
    expect(stripLiveControlTags('Del 1 ')).toBe('Del 1 ');
    expect(stripLiveControlTags('<div><ctrl><ctrlabc>ok</div>')).toBe('<div><ctrl><ctrlabc>ok</div>');
    expect(stripLiveControlTags('')).toBe('');
  });

  it('skall utföra taggren extraktion i extractTextFromServerContent', () => {
    const content1 = {
      outputTranscription: {
        text: 'Rensa </s> bort'
      },
      modelTurn: {
        parts: [
          { text: 'Tanke del', thought: true },
          { text: 'Verklig <ctrl1> del 2', thought: false }
        ]
      }
    };
    expect(extractTextFromServerContent(content1)).toBe('Rensa  bort');

    const content2 = {
      outputTranscription: {
        text: '</s><ctrl0>'
      },
      modelTurn: {
        parts: [
          { text: 'Fallback text </s>', thought: false }
        ]
      }
    };
    expect(extractTextFromServerContent(content2)).toBe('Fallback text ');

    const content3 = {
      outputTranscription: {
        text: '<s>'
      },
      modelTurn: {
        parts: [
          { text: '<ctrl99>', thought: false }
        ]
      }
    };
    expect(extractTextFromServerContent(content3)).toBe('');
  });

  it('skall upprätthålla tagg- och blankstegssäker shouldResetIdleTimer', () => {
    expect(shouldResetIdleTimer({}, '   \n\t ')).toBe(false);
    expect(shouldResetIdleTimer({ serverContent: null }, '</s><ctrl0>')).toBe(false);
    
    const serverWithIgnored = {
      serverContent: {
        outputTranscription: { text: '  </s> ' },
        modelTurn: {
          parts: [
            { text: '<ctrl1>', thought: false },
            { text: 'Endast tanke', thought: true }
          ]
        }
      }
    };
    expect(shouldResetIdleTimer(serverWithIgnored)).toBe(false);
    expect(shouldResetIdleTimer({ setupComplete: true })).toBe(false);

    expect(shouldResetIdleTimer({}, 'Riktig text</s>')).toBe(true);

    const validServer = {
      serverContent: {
        outputTranscription: { text: 'Hej<ctrl2>' }
      }
    };
    expect(shouldResetIdleTimer(validServer)).toBe(true);

    const generationCompleteServer = {
      serverContent: {
        generationComplete: true
      }
    };
    expect(shouldResetIdleTimer(generationCompleteServer)).toBe(true);
  });
});
