/**
 * Complete Structured Toolset, Local Audio/Video Analyzers, & Transaction Diff Engine
 * for Ramu Editor AI Core.
 */

import {
  TEXT_STYLES_CATALOG,
  FONT_OPTIONS,
  CONTENT_LIBRARY_ITEMS,
  PROJECT_TEMPLATES,
  EXPORT_PRESETS,
  searchCatalog,
  buildEditorSnapshot,
} from './agent-catalog.js';
import { copyClip, setKey } from './composition.js';
import { applyKeyframePreset, clearClipKeyframes } from './animations-engine.js';
import {
  ANIMATED_EMOJIS,
  CALLOUT_GRAPHICS,
  SOUND_EFFECTS_LIST,
  STARTER_INTROS,
  ANIMATED_INTRO_TEMPLATES,
  VIRAL_HUD_ELEMENTS,
  getSoundEffectWavUrl as defaultGetSoundEffectWavUrl,
} from './elements-library.js';
import { applyViralStyleRecipe, beatSplitAndAnimateClip } from './viral-styles.js';
import { EFFECTS, FILTERS } from './effects-catalog.js';
import { TRANSITIONS } from './transitions-catalog.js';
import {
  uid as defaultUid,
  importLocalFile as defaultImportLocalFile,
  generateSampleVisualClip as defaultGenerateSampleVisualClip,
  generateShapeStickerAsset as defaultGenerateShapeStickerAsset,
  generateSynthAudioAsset as defaultGenerateSynthAudioAsset,
} from './media-engine.js';
import { ASPECT_RATIOS } from './project-store.js';

export const AGENT_TOOL_DECLARATIONS = [
  {
    name: 'inspect_timeline',
    description: 'Refresh and return the complete live project snapshot, tracks, clips, spatial coordinates, media library, markers, and timeline diagnostics (gaps, overlaps, A/V sync, audio clipping risks, unused assets).',
    parameters: {
      type: 'object',
      properties: {
        includeDiagnostics: {
          type: 'boolean',
          description: 'Include full timeline diagnostics (default true).',
        },
      },
      required: [],
    },
  },
  {
    name: 'search_catalog',
    description: 'Search built-in Ramu Editor catalogs for exact IDs across effects (196), filters (112), transitions (89+), animations, emojis (1,199), callouts, sound effects (20), text styles, fonts, content library, audio DSP/EQ, blend modes, and project templates.',
    parameters: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          description: 'Category to search: all, effects, filters, filterSets, transitions, animations, emojis, callouts, sfx, text, audio, content, templates, blendModes, aspectRatios.',
        },
        query: {
          type: 'string',
          description: 'Case-insensitive search query (e.g. "glitch", "cinematic", "fade", "arrow", "ding").',
        },
        limit: {
          type: 'number',
          description: 'Maximum number of matching items to return (default 25, max 100).',
        },
      },
      required: [],
    },
  },
  {
    name: 'sample_video_frames',
    description: 'Seek the stage renderer to specific timestamps and capture real JPEG frames of the video & composited overlays so you can visually inspect framing, lighting, composition, and text legibility.',
    parameters: {
      type: 'object',
      properties: {
        timestamps: {
          type: 'array',
          items: { type: 'number' },
          description: 'Exact timeline timestamps in seconds to capture. If omitted, samples evenly across the timeline.',
        },
        count: {
          type: 'number',
          description: 'Number of evenly spaced frames to sample when timestamps is omitted (default 4, max 8).',
        },
        width: {
          type: 'number',
          description: 'Output frame width in pixels (default 480).',
        },
      },
      required: [],
    },
  },
  {
    name: 'analyze_audio_and_silence',
    description: 'Decode a clip audio track locally via Web Audio API to measure RMS loudness, peak dBFS, clipping samples, silent time ranges, and beat/onset timestamps.',
    parameters: {
      type: 'object',
      properties: {
        clipId: {
          type: 'string',
          description: 'Target clip ID. Defaults to selected clip or first audio/video clip with audio.',
        },
        silenceDbThreshold: {
          type: 'number',
          description: 'Silence threshold in dBFS (default -38).',
        },
        minSilenceSec: {
          type: 'number',
          description: 'Minimum silence duration in seconds to report (default 0.45).',
        },
      },
      required: [],
    },
  },
  {
    name: 'detect_scene_cuts_and_quality',
    description: 'Sample stage frames across the timeline to detect scene cuts (luma jumps), static/duplicate stretches, brightness/exposure, contrast, and sharpness quality metrics.',
    parameters: {
      type: 'object',
      properties: {
        stepSec: {
          type: 'number',
          description: 'Time step between frame samples in seconds.',
        },
        maxSamples: {
          type: 'number',
          description: 'Maximum frame samples (default 20, max 40).',
        },
      },
      required: [],
    },
  },
  {
    name: 'edit_clip_timeline',
    description: 'Edit clips on the timeline: split, trim, delete, ripple_delete, move, duplicate, freeze_frame, detach_audio, set_track, merge_next, or select.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['split', 'trim', 'delete', 'ripple_delete', 'move', 'duplicate', 'freeze_frame', 'detach_audio', 'set_track', 'merge_next', 'select'],
          description: 'Timeline edit operation to perform.',
        },
        clipId: {
          type: 'string',
          description: 'Target clip ID (defaults to currently selected clip).',
        },
        time: {
          type: 'number',
          description: 'Timestamp in seconds for split or freeze_frame (defaults to playhead).',
        },
        newStart: {
          type: 'number',
          description: 'New start time in seconds for move or duplicate.',
        },
        trimStart: {
          type: 'number',
          description: 'New source trim-in offset in seconds for trim.',
        },
        duration: {
          type: 'number',
          description: 'New clip duration in seconds for trim.',
        },
        track: {
          type: 'string',
          description: 'Target track ID for move, duplicate, or set_track.',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'organize_and_sync_timeline',
    description: 'Perform multi-clip timeline organization: close_gaps, align_to_beats, add_track, add_marker, sync_audio_to_video, or balance_tracks.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['close_gaps', 'align_to_beats', 'beat_cut_flash', 'add_track', 'add_marker', 'sync_audio_to_video', 'balance_tracks'],
          description: 'Organization or synchronization action.',
        },
        clipId: { type: 'string', description: 'Target clip ID for beat_cut_flash.' },
        bpm: { type: 'number', description: 'BPM tempo (60..220) for beat_cut_flash.' },
        framesPerCut: { type: 'number', description: 'Fixed frames per slice (e.g. 2..6 for rapid flash strobe cuts) at 30fps.' },
        beatMode: { type: 'string', enum: ['velocity', 'flash', 'carousel'], description: 'Animation style for beat_cut_flash slices.' },
        track: {
          type: 'string',
          description: 'Optional track ID to scope close_gaps or align_to_beats.',
        },
        trackKind: {
          type: 'string',
          enum: ['video', 'overlay', 'text', 'audio'],
          description: 'Kind of track to create for add_track.',
        },
        markerColor: {
          type: 'string',
          description: 'Hex color for add_marker (e.g. "#f7c948").',
        },
        markerLabel: {
          type: 'string',
          description: 'Label text for add_marker.',
        },
        time: {
          type: 'number',
          description: 'Timestamp in seconds for add_marker (defaults to playhead).',
        },
        beatTimes: {
          type: 'array',
          items: { type: 'number' },
          description: 'Array of beat timestamps in seconds for align_to_beats.',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'transform_and_crop_clip',
    description: 'Adjust clip spatial transform (x/y in -50..50 stage coords, scale %, rotation deg, opacity 0..1), crop percentages, centerOnSubject, blendMode, or project aspectRatio.',
    parameters: {
      type: 'object',
      properties: {
        clipId: {
          type: 'string',
          description: 'Target clip ID (defaults to selected clip).',
        },
        x: { type: 'number', description: 'Horizontal position (-50 left to +50 right, 0 center).' },
        y: { type: 'number', description: 'Vertical position (-50 top to +50 bottom, 0 center).' },
        scale: { type: 'number', description: 'Scale percentage (100 = default fit).' },
        rotation: { type: 'number', description: 'Rotation in degrees.' },
        opacity: { type: 'number', description: 'Opacity from 0.0 to 1.0.' },
        cropLeft: { type: 'number', description: 'Left crop percentage (0..45).' },
        cropRight: { type: 'number', description: 'Right crop percentage (0..45).' },
        cropTop: { type: 'number', description: 'Top crop percentage (0..45).' },
        cropBottom: { type: 'number', description: 'Bottom crop percentage (0..45).' },
        centerOnSubject: { type: 'boolean', description: 'Reset x=0, y=0 to center clip in frame.' },
        aspectRatio: {
          type: 'string',
          description: 'Optional project aspect ratio: 16:9, 9:16, 1:1, 4:5, 4:3, 21:9, 2:3.',
        },
        blendMode: { type: 'string', description: 'Canvas 2D blend mode (e.g. source-over, screen, multiply, overlay).' },
      },
      required: [],
    },
  },
  {
    name: 'set_speed_and_animation',
    description: 'Set clip playback speed (0.25x..4x), speedRamp, combinable In/Loop/Out animations, fadeIn/fadeOut, or property keyframes.',
    parameters: {
      type: 'object',
      properties: {
        clipId: { type: 'string', description: 'Target clip ID (defaults to selected clip).' },
        speed: { type: 'number', description: 'Playback speed multiplier (0.25 to 4.0).' },
        speedRamp: {
          type: 'string',
          enum: ['none', 'rampIn', 'rampOut', 'pulseRamp'],
          description: 'Dynamic speed ramp curve.',
        },
        animIn: { type: 'string', description: 'Intro animation ID (e.g. fadeIn, zoomIn, popIn, slideLeft, blurReveal).' },
        animLoop: { type: 'string', description: 'Loop animation ID (e.g. none, slowZoomIn, slowZoomOut, pulse, float, gentleSway).' },
        animOut: { type: 'string', description: 'Outro animation ID (e.g. none, fadeOut, zoomOut, slideOutLeft).' },
        animInDur: { type: 'number', description: 'Intro animation duration in seconds.' },
        animOutDur: { type: 'number', description: 'Outro animation duration in seconds.' },
        fadeIn: { type: 'number', description: 'Opacity/audio fade-in duration in seconds.' },
        fadeOut: { type: 'number', description: 'Opacity/audio fade-out duration in seconds.' },
        keyframePreset: { type: 'string', description: 'Apply one of 70 predefined keyframe presets (e.g. "kf_slideInLeft", "kf_carouselSlideLeft", "kf_velocityHitZoom", "kf_bassPumpLoop", "kf_slideWiggleLeft", "kf_heistEntry", "kf_montageSlam").' },
        keyframeIntensity: { type: 'number', description: 'Strength multiplier around baseline (0.25..2.5, default 1.0).' },
        keyframeDurationScale: { type: 'number', description: 'Timing scale factor (0.25..3.0, <1 = faster, >1 = slower).' },
        stackKeyframes: { type: 'boolean', description: 'If true, stacks new keyframePreset onto existing keyframes instead of replacing them.' },
        clearKeyframes: { type: 'boolean', description: 'If true, removes all keyframes from the clip before applying other settings.' },
        keyframe: {
          type: 'object',
          description: 'Add/update or clear a property keyframe.',
          properties: {
            prop: { type: 'string', description: 'Property name (x, y, scale, rotation, opacity, volume, zoom, etc.).' },
            time: { type: 'number', description: 'Clip-local time in seconds.' },
            value: { type: 'number', description: 'Keyframe value.' },
            clearProp: { type: 'boolean', description: 'If true, clears all keyframes for prop.' },
          },
          required: ['prop'],
        },
      },
      required: [],
    },
  },
  {
    name: 'apply_visual_look',
    description: 'Apply named looks (cinematic, heist, warm_golden, moody_noir, vibrant_social, clean_natural, reset), filters, stacked effects, transitions, 14-parameter color grading, or match color from another clip.',
    parameters: {
      type: 'object',
      properties: {
        clipId: { type: 'string', description: 'Target clip ID (defaults to selected visual clip).' },
        presetName: {
          type: 'string',
          enum: ['cinematic', 'heist', 'warm_golden', 'moody_noir', 'vibrant_social', 'clean_natural', 'reset'],
          description: 'High-level curated look preset.',
        },
        filterPreset: { type: 'string', description: 'Filter ID from catalog (e.g. cinematic, orangeTeal, goldenHour, noir).' },
        effectIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'Array of effect IDs to apply as effectStack (e.g. ["vignette", "filmGrain"]).',
        },
        transitionInType: { type: 'string', description: 'Transition-in ID (e.g. crossfade, fadeBlack, zoomInTr, whipPanTr).' },
        transitionInDur: { type: 'number', description: 'Transition-in duration in seconds (0.2..6.0).' },
        exposure: { type: 'number', description: 'Exposure % (default 100).' },
        contrast: { type: 'number', description: 'Contrast % (default 100).' },
        saturation: { type: 'number', description: 'Saturation % (default 100).' },
        temperature: { type: 'number', description: 'Temperature -100..100 (default 0).' },
        tint: { type: 'number', description: 'Tint -100..100 (default 0).' },
        vibrance: { type: 'number', description: 'Vibrance -100..100 (default 0).' },
        highlights: { type: 'number', description: 'Highlights -100..100 (default 0).' },
        shadows: { type: 'number', description: 'Shadows -100..100 (default 0).' },
        whites: { type: 'number', description: 'Whites -100..100 (default 0).' },
        blacks: { type: 'number', description: 'Blacks -100..100 (default 0).' },
        gamma: { type: 'number', description: 'Gamma % (default 100).' },
        gain: { type: 'number', description: 'Gain % (default 100).' },
        offset: { type: 'number', description: 'Offset -50..50 (default 0).' },
        hue: { type: 'number', description: 'Hue shift degrees -180..180 (default 0).' },
        customColor: { type: 'string', description: 'Optional accent hex color for lighting/outline effects such as glowOutlineOnly, hollowBorderGlow, or neonGlow (e.g. "#974cff", "#00e5ff").' },
        matchReferenceClipId: { type: 'string', description: 'Copy filter, effects, and color grading from this reference clip ID.' },
      },
      required: [],
    },
  },
  {
    name: 'add_or_edit_text',
    description: 'Add a new text/caption/title clip or update an existing text clip with style presets, positioning/region, font, colors, background, outline, shadow, and animations.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['add', 'update'], description: 'Add a new text clip or update an existing one.' },
        clipId: { type: 'string', description: 'Clip ID to update when action is update.' },
        stylePreset: {
          type: 'string',
          enum: ['plain', 'creator', 'textbox', 'pride', 'button', 'bubble', 'retro', 'impactPop', 'horrorWarning', 'watermarkStamp', 'typewriter', 'subtitle'],
          description: 'Built-in text style preset.',
        },
        content: { type: 'string', description: 'Primary multi-line text content.' },
        secondaryText: { type: 'string', description: 'Optional secondary/subtitle line.' },
        start: { type: 'number', description: 'Start time in seconds (defaults to playhead).' },
        duration: { type: 'number', description: 'Duration in seconds (default 4.5).' },
        track: { type: 'string', description: 'Target track ID (default "text").' },
        x: { type: 'number', description: 'Horizontal stage offset (-50..50).' },
        y: { type: 'number', description: 'Vertical stage offset (-50..50).' },
        region: {
          type: 'string',
          enum: ['top-mid', 'top-left', 'top-right', 'center', 'bottom-mid', 'lower-third'],
          description: 'Named stage placement region.',
        },
        fontFamily: { type: 'string', description: 'Font ID or CSS font family string.' },
        fontSize: { type: 'number', description: 'Font size in px.' },
        lineHeight: { type: 'number', description: 'Line height multiplier (default 1.24).' },
        fontWeight: { type: 'string', description: 'Font weight (e.g. "500", "700", "800").' },
        italic: { type: 'boolean', description: 'Italic text toggle.' },
        align: { type: 'string', enum: ['left', 'center', 'right'], description: 'Text alignment.' },
        color: { type: 'string', description: 'Text fill hex color.' },
        bgEnabled: { type: 'boolean', description: 'Enable background box.' },
        bgColor: { type: 'string', description: 'Background box color.' },
        outlineWidth: { type: 'number', description: 'Text outline stroke width in px.' },
        outlineColor: { type: 'string', description: 'Text outline color.' },
        shadowBlur: { type: 'number', description: 'Drop shadow blur in px.' },
        animIn: { type: 'string', description: 'Intro animation ID.' },
        animOut: { type: 'string', description: 'Outro animation ID.' },
      },
      required: ['action'],
    },
  },
  {
    name: 'add_element_media_or_sfx',
    description: 'Insert built-in SFX, animated emojis, vector callouts, starter intros, .rawr animated intros, synth music, shapes, visual backgrounds, or apply a full project starter template.',
    parameters: {
      type: 'object',
      properties: {
        kind: {
          type: 'string',
          enum: ['sfx', 'emoji', 'callout', 'viral_hud', 'starter_intro', 'rawr_intro', 'music', 'shape', 'background', 'template'],
          description: 'Category of built-in asset/element to add.',
        },
        idOrQuery: { type: 'string', description: 'Exact ID, emoji character, or search label.' },
        label: { type: 'string', description: 'Optional custom label override.' },
        customText: { type: 'string', description: 'Optional custom HUD text for viral_hud overlays (e.g. handle or banner label).' },
        subtitle: { type: 'string', description: 'Optional secondary HUD text (e.g. right-side incidentBanner label).' },
        customColor: { type: 'string', description: 'Optional hex color for viral_hud (e.g. "#ffffff", "#ff2b3d").' },
        eras: { type: 'array', items: { type: 'string' }, description: 'Custom era/year markers for eraScrubber (e.g. ["2022","2023","2024","2025"]).' },
        start: { type: 'number', description: 'Timeline start in seconds (defaults to playhead).' },
        duration: { type: 'number', description: 'Clip duration in seconds.' },
        track: { type: 'string', description: 'Optional target track override.' },
        x: { type: 'number', description: 'Horizontal position (-50..50).' },
        y: { type: 'number', description: 'Vertical position (-50..50).' },
      },
      required: ['kind'],
    },
  },
  {
    name: 'adjust_audio_mix',
    description: 'Control clip audio volume, gain (dB), EQ (bass/treble/eqMode), filters (highPass/lowPass), dynamics (compressor), AI noise reduction, reverb, visualizer mode, fade in/out, track ducking, video duration matching, or automated silence removal.',
    parameters: {
      type: 'object',
      properties: {
        clipId: { type: 'string', description: 'Target audio/video clip ID (defaults to selected clip or first audio clip).' },
        volume: { type: 'number', description: 'Linear volume multiplier (0.0 to 2.0, where 1.0 is 100%).' },
        muted: { type: 'boolean', description: 'Mute or unmute clip.' },
        gainDb: { type: 'number', description: 'Gain in dB (-24 to +24).' },
        bassDb: { type: 'number', description: 'Bass shelf in dB (-18 to +18).' },
        trebleDb: { type: 'number', description: 'Treble shelf in dB (-18 to +18).' },
        pan: { type: 'number', description: 'Stereo pan (-100 left to +100 right).' },
        highPassHz: { type: 'number', description: 'High-pass cutoff frequency in Hz (20..2000).' },
        lowPassHz: { type: 'number', description: 'Low-pass cutoff frequency in Hz (500..20000).' },
        compressorPct: { type: 'number', description: 'Dynamic compressor amount (0..100).' },
        aiNoiseReductionPct: { type: 'number', description: 'Spectral AI noise reduction amount (0..100).' },
        reverbPct: { type: 'number', description: 'Reverb wet mix (0..100).' },
        eqMode: { type: 'string', enum: ['none', '3band', '15band', 'parametric'], description: 'EQ mode.' },
        visualizerMode: { type: 'string', enum: ['none', 'dance', 'level', 'light', 'spectrum', 'waveform'], description: 'Stage audio visualizer overlay.' },
        fadeIn: { type: 'number', description: 'Audio fade-in duration in seconds.' },
        fadeOut: { type: 'number', description: 'Audio fade-out duration in seconds.' },
        removeSilences: {
          type: 'object',
          description: 'Automatically detect silent ranges and cut/ripple them out of the clip.',
          properties: {
            thresholdDb: { type: 'number', description: 'Silence threshold in dBFS (default -38).' },
            minSilenceSec: { type: 'number', description: 'Minimum silence length in seconds (default 0.45).' },
            paddingSec: { type: 'number', description: 'Keep padding around speech edges in seconds (default 0.08).' },
          },
          required: [],
        },
        matchVideoDuration: { type: 'boolean', description: 'Trim/adjust audio clip duration to match total video track end.' },
        duckOtherTracksDb: { type: 'number', description: 'Reduce gain on all other unmuted audio clips by this dB amount (e.g. -8).' },
      },
      required: [],
    },
  },
  {
    name: 'playback_and_ui_control',
    description: 'Control playback, playhead seeking, project background color, left/right UI drawer tabs, export readiness recommendation, export modal, or undo/redo.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['play', 'pause', 'seek', 'set_bg_color', 'open_left_tab', 'open_right_tab', 'recommend_export', 'open_export', 'undo', 'redo'],
          description: 'UI or playback control action.',
        },
        time: { type: 'number', description: 'Target timestamp in seconds for seek.' },
        backgroundColor: { type: 'string', description: 'Stage background hex color for set_bg_color.' },
        tab: { type: 'string', description: 'Tab ID for open_left_tab or open_right_tab.' },
        targetHeight: { type: 'number', description: 'Preferred export height (480, 720, 1080) for recommend_export.' },
        fps: { type: 'number', description: 'Preferred export FPS (24, 30, 60) for recommend_export.' },
      },
      required: ['action'],
    },
  },
  {
    name: 'apply_viral_edit_style',
    description: 'Apply one of 6 complete CapCut / After Effects viral editing styles onto a clip or time range (Era Scrubber + Carousel, Flash BG Strobe + Cutout Glow, AE Velocity Tribute, Incident Datamosh Phonk, Analog Horror Silhouette, Fake Shorts Bait & Switch Flex).',
    parameters: {
      type: 'object',
      properties: {
        style: {
          type: 'string',
          enum: ['era_scrubber', 'flash_cutout', 'velocity_tribute', 'incident_datamosh', 'analog_horror', 'bait_switch_flex'],
          description: 'Viral edit style recipe ID.',
        },
        clipId: { type: 'string', description: 'Optional target clip ID (defaults to selected clip or first visual clip).' },
        start: { type: 'number', description: 'Optional start timestamp in seconds to isolate a range.' },
        end: { type: 'number', description: 'Optional end timestamp in seconds to isolate a range.' },
        bpm: { type: 'number', description: 'Beat BPM (60..220) for rhythmic cuts & velocity hits.' },
        titleText: { type: 'string', description: 'Custom headline or left incident banner text.' },
        subtitleText: { type: 'string', description: 'Custom right-side incident banner text.' },
        watermark: { type: 'string', description: 'Creator handle / watermark tag (e.g. "@RAMU.EDITS").' },
        eras: { type: 'array', items: { type: 'string' }, description: 'Year/era labels for era_scrubber (e.g. ["2021","2022","2023","2024"]).' },
        accentColor: { type: 'string', description: 'Hex accent color for glows, eyes, or scrubber needle.' },
        addOverlays: { type: 'boolean', description: 'Whether to insert HUD overlays and typography automatically (default true).' },
      },
      required: ['style'],
    },
  },
];

const REGION_COORDS = {
  'top-mid': { x: 0, y: -34 },
  'top-left': { x: -28, y: -34 },
  'top-right': { x: 28, y: -34 },
  center: { x: 0, y: 0 },
  'bottom-mid': { x: 0, y: 34 },
  'lower-third': { x: -18, y: 34 },
};

const LOOK_PRESETS = {
  cinematic: {
    filterPreset: 'cinematic',
    effectStack: ['vignette'],
    exposure: 98,
    contrast: 118,
    saturation: 92,
    temperature: -4,
    highlights: -14,
    shadows: 8,
    whites: 6,
    blacks: -10,
    vibrance: 10,
  },
  heist: {
    filterPreset: 'cinematic',
    effectStack: ['vignette'],
    exposure: 96,
    contrast: 130,
    saturation: 80,
    temperature: -14,
    tint: 2,
    highlights: -16,
    shadows: -14,
    whites: 10,
    blacks: -16,
    vibrance: 14,
  },
  warm_golden: {
    filterPreset: 'goldenHour',
    effectStack: [],
    exposure: 104,
    contrast: 108,
    saturation: 114,
    temperature: 22,
    tint: 4,
    highlights: -6,
    shadows: 12,
    vibrance: 16,
  },
  moody_noir: {
    filterPreset: 'noir',
    effectStack: ['vignette', 'filmGrain'],
    exposure: 92,
    contrast: 138,
    saturation: 45,
    temperature: -10,
    blacks: -18,
    shadows: -10,
  },
  vibrant_social: {
    filterPreset: 'vibrantVlogger',
    effectStack: [],
    exposure: 105,
    contrast: 114,
    saturation: 124,
    vibrance: 22,
    highlights: 8,
    shadows: 10,
  },
  clean_natural: {
    filterPreset: 'portrait',
    effectStack: [],
    exposure: 102,
    contrast: 105,
    saturation: 104,
    temperature: 4,
    vibrance: 8,
    highlights: -4,
    shadows: 6,
  },
  reset: {
    filterPreset: 'none',
    effectStack: [],
    exposure: 100,
    contrast: 100,
    saturation: 100,
    temperature: 0,
    tint: 0,
    vibrance: 0,
    highlights: 0,
    shadows: 0,
    whites: 0,
    blacks: 0,
    gamma: 100,
    gain: 100,
    offset: 0,
    hue: 0,
  },
};

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function findClipRecursive(clips, clipId) {
  for (const c of clips || []) {
    if (c.id === clipId) return c;
    if (Array.isArray(c.children)) {
      const hit = findClipRecursive(c.children, clipId);
      if (hit) return hit;
    }
  }
  return null;
}

function resolveClip(bridge, clipId, predicate = null) {
  const state = bridge.getState();
  const clips = state.project?.clips || [];
  if (clipId) {
    const byId = findClipRecursive(clips, clipId);
    if (byId) return byId;
  }
  if (state.selectedClipId) {
    const sel = findClipRecursive(clips, state.selectedClipId);
    if (sel && (!predicate || predicate(sel))) return sel;
  }
  if (predicate) return clips.find(predicate) || null;
  return clips[0] || null;
}

function resolveFontFamily(input) {
  if (!input || typeof input !== 'string') return FONT_OPTIONS[0].value;
  const low = input.trim().toLowerCase();
  const byOption = FONT_OPTIONS.find(
    (f) => f.id.toLowerCase() === low || f.label.toLowerCase() === low || f.value.toLowerCase() === low,
  );
  if (byOption) return byOption.value;
  if (low.includes('courier') || low.includes('mono')) return FONT_OPTIONS[3].value;
  if (low.includes('georgia') || low.includes('serif')) return FONT_OPTIONS[2].value;
  if (low.includes('impact')) return FONT_OPTIONS[4].value;
  if (low.includes('variable')) return FONT_OPTIONS[0].value;
  if (low.includes('segoe')) return FONT_OPTIONS[1].value;
  return input;
}

function getTimelineDuration(project) {
  return (project?.clips || []).reduce((max, c) => Math.max(max, (c.start || 0) + (c.duration || 0)), 0);
}

async function waitForRendererMediaReady(stageRenderer, timeoutMs = 350) {
  const cache = stageRenderer?.clipMediaCache;
  if (!cache || !cache.size) return;
  const pending = [];
  for (const cached of cache.values()) {
    const el = cached?.el;
    if (!el || el.tagName !== 'VIDEO') continue;
    if (el.seeking) {
      pending.push(
        new Promise((resolve) => {
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            el.removeEventListener('seeked', finish);
            resolve();
          };
          el.addEventListener('seeked', finish, { once: true });
          setTimeout(finish, timeoutMs);
        }),
      );
    }
  }
  if (pending.length) await Promise.all(pending);
}

async function decodeAssetAudioBuffer(asset) {
  if (!asset) throw new Error('Clip has no associated media asset.');
  let arr;
  if (asset.blob && typeof asset.blob.arrayBuffer === 'function') {
    arr = await asset.blob.arrayBuffer();
  } else if (asset.objectUrl || asset.url) {
    const res = await fetch(asset.objectUrl || asset.url);
    arr = await res.arrayBuffer();
  } else {
    throw new Error(`Asset "${asset.name || asset.id}" has no readable audio blob or URL.`);
  }

  const AudioCtx = typeof AudioContext !== 'undefined'
    ? AudioContext
    : (typeof webkitAudioContext !== 'undefined' ? webkitAudioContext : null);
  if (!AudioCtx) throw new Error('Web Audio API AudioContext is unavailable in this environment.');

  const ctx = new AudioCtx();
  try {
    return await ctx.decodeAudioData(arr.slice(0));
  } finally {
    if (typeof ctx.close === 'function') {
      ctx.close().catch(() => {});
    }
  }
}

function analyzeAudioBuffer(decoded, clip, { silenceDbThreshold = -38, minSilenceSec = 0.45 } = {}) {
  const sr = decoded.sampleRate;
  const channels = decoded.numberOfChannels;
  const totalSamples = decoded.length;
  const speed = Math.max(0.25, Number(clip?.speed ?? 1));
  const trimStart = Math.max(0, Number(clip?.trimStart ?? 0));
  const clipDur = Math.max(0.1, Number(clip?.duration ?? (totalSamples / sr)));
  const startSample = Math.min(totalSamples - 1, Math.floor(trimStart * sr));
  const endSample = Math.min(totalSamples, Math.ceil((trimStart + clipDur * speed) * sr));

  const chData = [];
  for (let c = 0; c < channels; c += 1) chData.push(decoded.getChannelData(c));

  let sumSq = 0;
  let sampleCount = 0;
  let peak = 0;
  let clippingSamples = 0;

  const winSamples = Math.max(256, Math.floor(sr * 0.05)); // 50ms windows
  const windows = [];

  for (let i = startSample; i < endSample; i += winSamples) {
    const wEnd = Math.min(endSample, i + winSamples);
    let wSq = 0;
    let wCount = 0;
    for (let j = i; j < wEnd; j += 1) {
      let mono = 0;
      for (let c = 0; c < channels; c += 1) mono += chData[c][j];
      mono /= channels;
      const absVal = Math.abs(mono);
      if (absVal > peak) peak = absVal;
      if (absVal >= 0.944) clippingSamples += 1; // >= -0.5 dBFS
      wSq += mono * mono;
      sumSq += mono * mono;
      wCount += 1;
      sampleCount += 1;
    }
    const wRms = wCount ? Math.sqrt(wSq / wCount) : 0;
    const wDb = wRms > 1e-7 ? 20 * Math.log10(wRms) : -120;
    const tlStart = (clip?.start || 0) + (i - startSample) / (sr * speed);
    const tlEnd = (clip?.start || 0) + (wEnd - startSample) / (sr * speed);
    windows.push({ start: tlStart, end: tlEnd, rms: wRms, db: wDb });
  }

  const rms = sampleCount ? Math.sqrt(sumSq / sampleCount) : 0;
  const rmsDb = rms > 1e-7 ? +(20 * Math.log10(rms)).toFixed(1) : -120;
  const peakDb = peak > 1e-7 ? +(20 * Math.log10(peak)).toFixed(1) : -120;

  const silentRanges = [];
  let silStart = null;
  let silEnd = null;
  for (const w of windows) {
    if (w.db < silenceDbThreshold) {
      if (silStart === null) silStart = w.start;
      silEnd = w.end;
    } else if (silStart !== null) {
      const dur = silEnd - silStart;
      if (dur >= minSilenceSec) {
        silentRanges.push({
          start: +silStart.toFixed(3),
          end: +silEnd.toFixed(3),
          duration: +dur.toFixed(3),
        });
      }
      silStart = null;
      silEnd = null;
    }
  }
  if (silStart !== null && silEnd !== null && (silEnd - silStart) >= minSilenceSec) {
    silentRanges.push({
      start: +silStart.toFixed(3),
      end: +silEnd.toFixed(3),
      duration: +(silEnd - silStart).toFixed(3),
    });
  }

  // Beat / onset peak detection using local energy rise
  const beatTimes = [];
  const avgRms = windows.reduce((acc, w) => acc + w.rms, 0) / Math.max(1, windows.length);
  const onsetThresh = Math.max(avgRms * 1.45, 0.04);
  let lastBeat = -1;
  for (let i = 1; i < windows.length - 1; i += 1) {
    const prev = windows[i - 1].rms;
    const curr = windows[i].rms;
    const next = windows[i + 1].rms;
    if (curr > onsetThresh && curr > prev * 1.25 && curr >= next && (windows[i].start - lastBeat) >= 0.28) {
      lastBeat = windows[i].start;
      beatTimes.push(+windows[i].start.toFixed(3));
      if (beatTimes.length >= 64) break;
    }
  }

  return {
    rmsDb,
    peakDb,
    clippingSamples,
    hasClippingRisk: clippingSamples > 0 || peakDb >= -0.5,
    silentRanges,
    beatTimes,
  };
}

function makeClipDiffKey(clip) {
  return {
    id: clip.id,
    label: clip.label,
    track: clip.track,
    start: +(clip.start || 0).toFixed(3),
    duration: +(clip.duration || 0).toFixed(3),
    trimStart: +(clip.trimStart || 0).toFixed(3),
    x: clip.x ?? 0,
    y: clip.y ?? 0,
    scale: clip.scale ?? 100,
    rotation: clip.rotation ?? 0,
    opacity: clip.opacity ?? 1,
    speed: clip.speed ?? 1,
    speedRamp: clip.speedRamp || 'none',
    muted: Boolean(clip.muted),
    volume: clip.volume ?? 1,
    blendMode: clip.blendMode || 'source-over',
    filterPreset: clip.filterPreset || 'none',
    filterStack: clip.filterStack || [],
    effectPreset: clip.effectPreset || 'none',
    effectStack: clip.effectStack || [],
    exposure: clip.exposure ?? 100,
    contrast: clip.contrast ?? 100,
    saturation: clip.saturation ?? 100,
    temperature: clip.temperature ?? 0,
    tint: clip.tint ?? 0,
    vibrance: clip.vibrance ?? 0,
    highlights: clip.highlights ?? 0,
    shadows: clip.shadows ?? 0,
    whites: clip.whites ?? 0,
    blacks: clip.blacks ?? 0,
    gamma: clip.gamma ?? 100,
    gain: clip.gain ?? 100,
    offset: clip.offset ?? 0,
    hue: clip.hue ?? 0,
    crop: clip.crop || null,
    animIn: clip.animIn || 'none',
    animLoop: clip.animLoop || 'none',
    animOut: clip.animOut || 'none',
    fadeIn: clip.fadeIn ?? 0,
    fadeOut: clip.fadeOut ?? 0,
    transitionIn: clip.transitionIn || null,
    text: clip.text || null,
    audioDsp: clip.audioDsp || null,
    keyframes: clip.keyframes || null,
  };
}

export function createAgentExecutor(bridge) {
  const helpers = bridge?.mediaEngineHelpers || {};
  const uid = helpers.uid || defaultUid;
  const importLocalFile = helpers.importLocalFile || defaultImportLocalFile;
  const generateSampleVisualClip = helpers.generateSampleVisualClip || defaultGenerateSampleVisualClip;
  const generateShapeStickerAsset = helpers.generateShapeStickerAsset || defaultGenerateShapeStickerAsset;
  const generateSynthAudioAsset = helpers.generateSynthAudioAsset || defaultGenerateSynthAudioAsset;
  const getSoundEffectWavUrl = helpers.getSoundEffectWavUrl || defaultGetSoundEffectWavUrl;

  function refreshUI() {
    bridge?.renderAll?.();
    bridge?.scheduleSave?.();
  }

  function snapshotProject() {
    const state = bridge.getState();
    const project = state.project || {};
    return {
      projectMeta: structuredClone({
        title: project.title || 'Untitled video',
        aspectRatio: project.aspectRatio || '16:9',
        backgroundColor: project.backgroundColor || '#090911',
        trackOrder: project.trackOrder || ['text', 'overlay', 'video', 'audio'],
        tracks: project.tracks || {},
        markers: project.markers || [],
        notes: project.notes || '',
        customFilterPresets: project.customFilterPresets || [],
        clips: project.clips || [],
      }),
      mediaIds: (project.mediaLibrary || []).map((a) => a.id),
      currentTime: state.currentTime || 0,
      selectedClipId: state.selectedClipId || null,
      stageVisualizerMode: state.stageVisualizerMode || 'none',
    };
  }

  function restoreSnapshot(snap) {
    if (!snap?.projectMeta) return;
    const state = bridge.getState();
    const restored = structuredClone(snap.projectMeta);
    state.project.title = restored.title;
    state.project.aspectRatio = restored.aspectRatio;
    state.project.backgroundColor = restored.backgroundColor;
    state.project.trackOrder = restored.trackOrder;
    state.project.tracks = restored.tracks;
    state.project.markers = restored.markers;
    state.project.notes = restored.notes;
    state.project.customFilterPresets = restored.customFilterPresets;
    state.project.clips = restored.clips;
    if (Array.isArray(snap.mediaIds) && Array.isArray(state.project.mediaLibrary)) {
      const keep = new Set(snap.mediaIds);
      state.project.mediaLibrary = state.project.mediaLibrary.filter((a) => keep.has(a.id));
    }
    state.currentTime = snap.currentTime ?? 0;
    state.selectedClipId = snap.selectedClipId ?? null;
    state.stageVisualizerMode = snap.stageVisualizerMode ?? 'none';

    bridge.syncHeaderFromProject?.();
    bridge.syncViewportAspectRatio?.();
    refreshUI();
  }

  function computeChangeSummary(beforeSnap, afterSnap) {
    const before = beforeSnap?.projectMeta || {};
    const after = afterSnap?.projectMeta || {};
    const bClips = new Map((before.clips || []).map((c) => [c.id, makeClipDiffKey(c)]));
    const aClips = new Map((after.clips || []).map((c) => [c.id, makeClipDiffKey(c)]));

    const clipsAdded = [];
    const clipsRemoved = [];
    const clipsModified = [];
    const summaryLines = [];

    for (const [id, ac] of aClips.entries()) {
      if (!bClips.has(id)) {
        clipsAdded.push({ id, label: ac.label, track: ac.track, start: ac.start, duration: ac.duration });
        summaryLines.push(`+ Added "${ac.label}" on ${ac.track} (${ac.start.toFixed(1)}s, ${ac.duration.toFixed(1)}s)`);
      } else {
        const bc = bClips.get(id);
        const changedFields = [];
        for (const field of Object.keys(ac)) {
          if (field === 'id') continue;
          if (JSON.stringify(bc[field]) !== JSON.stringify(ac[field])) {
            changedFields.push(field);
          }
        }
        if (changedFields.length) {
          clipsModified.push({ id, label: ac.label, track: ac.track, changedFields });
          summaryLines.push(`~ Updated "${ac.label}" (${changedFields.slice(0, 5).join(', ')}${changedFields.length > 5 ? ', ...' : ''})`);
        }
      }
    }

    for (const [id, bc] of bClips.entries()) {
      if (!aClips.has(id)) {
        clipsRemoved.push({ id, label: bc.label, track: bc.track, start: bc.start, duration: bc.duration });
        summaryLines.push(`- Removed "${bc.label}" from ${bc.track}`);
      }
    }

    const bTracks = new Set(before.trackOrder || []);
    const aTracks = new Set(after.trackOrder || []);
    const tracksAdded = [...aTracks].filter((t) => !bTracks.has(t));
    const tracksRemoved = [...bTracks].filter((t) => !aTracks.has(t));
    for (const t of tracksAdded) summaryLines.push(`+ Added track "${t}"`);
    for (const t of tracksRemoved) summaryLines.push(`- Removed track "${t}"`);

    const markersAdded = Math.max(0, (after.markers?.length || 0) - (before.markers?.length || 0));
    const markersRemoved = Math.max(0, (before.markers?.length || 0) - (after.markers?.length || 0));
    if (markersAdded > 0) summaryLines.push(`+ Added ${markersAdded} marker(s)`);
    if (markersRemoved > 0) summaryLines.push(`- Removed ${markersRemoved} marker(s)`);

    const projectChanges = [];
    if (before.title !== after.title) projectChanges.push('title');
    if (before.aspectRatio !== after.aspectRatio) projectChanges.push('aspectRatio');
    if (before.backgroundColor !== after.backgroundColor) projectChanges.push('backgroundColor');
    if ((beforeSnap?.stageVisualizerMode || 'none') !== (afterSnap?.stageVisualizerMode || 'none')) {
      projectChanges.push('stageVisualizerMode');
    }
    if (projectChanges.length) {
      summaryLines.push(`~ Project settings updated (${projectChanges.join(', ')})`);
    }

    const totalChanges = clipsAdded.length
      + clipsRemoved.length
      + clipsModified.length
      + tracksAdded.length
      + tracksRemoved.length
      + markersAdded
      + markersRemoved
      + projectChanges.length;

    return {
      totalChanges,
      clipsAdded,
      clipsRemoved,
      clipsModified,
      tracksAdded,
      tracksRemoved,
      markersAdded,
      markersRemoved,
      projectChanges,
      summaryLines,
    };
  }

  function analyzeTimelineExportReadiness(prefs = {}) {
    const snap = buildEditorSnapshot(bridge);
    const clips = snap.clips || [];
    const diag = snap.diagnostics || {};
    const warnings = [];
    const blockers = [];

    if (!clips.length || snap.project.totalDuration <= 0.05) {
      blockers.push('Timeline has no active clips. Add media or text before exporting.');
    }
    const missingAssets = (snap.mediaLibrary || []).filter((m) => m.missingBlob && m.usedByClipCount > 0);
    if (missingAssets.length) {
      blockers.push(`${missingAssets.length} used media asset(s) have missing blobs and need relinking.`);
    }
    if ((diag.gaps || []).some((g) => g.track.startsWith('video') && g.duration > 0.25)) {
      warnings.push('There are black gaps on the video track that may cause blank frames during export.');
    }
    if ((diag.avSyncIssues || []).length) {
      warnings.push(`${diag.avSyncIssues.length} A/V sync or duplicate audio issue(s) detected.`);
    }
    if ((diag.audioClippingRisks || []).length) {
      warnings.push(`${diag.audioClippingRisks.length} clip(s) have high gain and may clip above 0 dBFS.`);
    }

    const hasMotionHeavy = clips.some((c) => (c.speed ?? 1) > 1.3 || (c.speedRamp && c.speedRamp !== 'none'));
    const targetHeight = EXPORT_PRESETS.resolutions.includes(Number(prefs.targetHeight))
      ? Number(prefs.targetHeight)
      : 1080;
    const fps = EXPORT_PRESETS.fps.includes(Number(prefs.fps))
      ? Number(prefs.fps)
      : (hasMotionHeavy ? 60 : 30);

    const dims = ASPECT_RATIOS[snap.project.aspectRatio] || ASPECT_RATIOS['16:9'];
    const scaleRatio = targetHeight / dims.height;
    const outW = Math.round((dims.width * scaleRatio) / 2) * 2;
    const outH = Math.round(targetHeight / 2) * 2;

    return {
      ready: blockers.length === 0,
      blockers,
      warnings,
      recommendedSettings: {
        targetHeight,
        fps,
        format: EXPORT_PRESETS.format,
        aspectRatio: snap.project.aspectRatio,
        width: outW,
        height: outH,
        estimatedDurationSec: snap.project.totalDuration,
      },
    };
  }

  async function sampleVideoFrames(args = {}) {
    const state = bridge.getState();
    const renderer = bridge.stageRenderer;
    if (!renderer?.canvas) {
      return { ok: false, error: 'StageRenderer canvas is not initialized.' };
    }

    const totalDuration = Math.max(0.1, getTimelineDuration(state.project));
    let timestamps;
    if (Array.isArray(args.timestamps) && args.timestamps.length) {
      timestamps = args.timestamps
        .slice(0, 8)
        .map((t) => clamp(Number(t) || 0, 0, Math.max(0, totalDuration - 0.02)));
    } else {
      const count = clamp(Math.round(Number(args.count) || 4), 1, 8);
      if (count === 1) {
        timestamps = [clamp(state.currentTime || 0, 0, Math.max(0, totalDuration - 0.02))];
      } else {
        const startT = totalDuration > 0.4 ? 0.05 : 0;
        const endT = Math.max(startT, totalDuration - 0.05);
        timestamps = Array.from({ length: count }, (_, i) => +(startT + ((endT - startT) * i) / (count - 1)).toFixed(2));
      }
    }

    const srcCanvas = renderer.canvas;
    const targetW = clamp(Math.round(Number(args.width) || 480), 160, 720);
    const targetH = Math.max(90, Math.round((targetW * (srcCanvas.height || 720)) / Math.max(1, srcCanvas.width || 1280)));
    const offscreen = document.createElement('canvas');
    offscreen.width = targetW;
    offscreen.height = targetH;
    const offCtx = offscreen.getContext('2d');

    const origTime = state.currentTime || 0;
    const origPlaying = Boolean(state.isPlaying);
    if (origPlaying) bridge.setPlaying?.(false);

    const inlineImages = [];
    try {
      for (const t of timestamps) {
        state.currentTime = t;
        renderer.render(t, false, true);
        await waitForRendererMediaReady(renderer, 350);
        renderer.renderFrameAt(t);
        offCtx.clearRect(0, 0, targetW, targetH);
        offCtx.drawImage(srcCanvas, 0, 0, targetW, targetH);
        const dataUrl = offscreen.toDataURL('image/jpeg', 0.82);
        inlineImages.push({
          timestamp: +t.toFixed(2),
          mimeType: 'image/jpeg',
          data: dataUrl,
        });
      }
    } finally {
      state.currentTime = origTime;
      renderer.render(origTime, false, state.previewMuted);
    }

    return {
      ok: true,
      frameCount: inlineImages.length,
      width: targetW,
      height: targetH,
      timestamps: inlineImages.map((f) => f.timestamp),
      inlineImages,
    };
  }

  async function analyzeAudioAndSilence(args = {}) {
    const state = bridge.getState();
    const clip = resolveClip(
      bridge,
      args.clipId,
      (c) => (c.mediaType === 'audio' || (c.mediaType === 'video' && !c.muted)) && c.assetId,
    );
    if (!clip) {
      return { ok: false, error: 'No audio or unmuted video clip found on timeline.' };
    }
    const asset = (state.project?.mediaLibrary || []).find((a) => a.id === clip.assetId);
    if (!asset) {
      return { ok: false, error: `Clip "${clip.label}" has no media asset to decode.` };
    }

    const decoded = await decodeAssetAudioBuffer(asset);
    const silenceDbThreshold = Number(args.silenceDbThreshold ?? -38);
    const minSilenceSec = clamp(Number(args.minSilenceSec ?? 0.45), 0.1, 10);
    const metrics = analyzeAudioBuffer(decoded, clip, { silenceDbThreshold, minSilenceSec });

    return {
      ok: true,
      clipId: clip.id,
      label: clip.label,
      duration: +Number(clip.duration || 0).toFixed(3),
      sampleRate: decoded.sampleRate,
      channels: decoded.numberOfChannels,
      silenceDbThreshold,
      minSilenceSec,
      ...metrics,
    };
  }

  async function detectSceneCutsAndQuality(args = {}) {
    const state = bridge.getState();
    const renderer = bridge.stageRenderer;
    if (!renderer?.canvas) {
      return { ok: false, error: 'StageRenderer canvas is not initialized.' };
    }

    const totalDuration = Math.max(0.1, getTimelineDuration(state.project));
    const maxSamples = clamp(Math.round(Number(args.maxSamples) || 20), 2, 40);
    const rawStep = Number(args.stepSec) > 0 ? Number(args.stepSec) : totalDuration / Math.max(1, maxSamples - 1);
    const stepSec = Math.max(0.1, rawStep);

    const timestamps = [];
    for (let t = 0; t <= totalDuration + 0.001 && timestamps.length < maxSamples; t += stepSec) {
      timestamps.push(+Math.min(totalDuration - 0.01, Math.max(0, t)).toFixed(2));
    }
    if (timestamps.length < 2 && totalDuration > 0.2) {
      timestamps.push(+(totalDuration - 0.02).toFixed(2));
    }

    const w = 160;
    const h = 90;
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d', { willReadFrequently: true });

    const origTime = state.currentTime || 0;
    if (state.isPlaying) bridge.setPlaying?.(false);

    let prevLuma = null;
    const samples = [];
    const sceneCuts = [];
    const staticStretches = [];
    let staticStart = null;

    try {
      for (const t of timestamps) {
        state.currentTime = t;
        renderer.render(t, false, true);
        await waitForRendererMediaReady(renderer, 250);
        renderer.renderFrameAt(t);

        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(renderer.canvas, 0, 0, w, h);
        const pixels = ctx.getImageData(0, 0, w, h).data;
        const luma = new Float32Array(w * h);

        let sum = 0;
        let sumSq = 0;
        let edgeSum = 0;
        for (let y = 0; y < h; y += 1) {
          for (let x = 0; x < w; x += 1) {
            const p = (y * w + x) * 4;
            const yVal = 0.299 * pixels[p] + 0.587 * pixels[p + 1] + 0.114 * pixels[p + 2];
            const idx = y * w + x;
            luma[idx] = yVal;
            sum += yVal;
            sumSq += yVal * yVal;
            if (x > 0) edgeSum += Math.abs(yVal - luma[idx - 1]);
          }
        }

        const n = w * h;
        const mean = sum / n;
        const contrast = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
        const sharpness = edgeSum / n;

        let deltaLuma = 0;
        if (prevLuma) {
          let diffSum = 0;
          for (let i = 0; i < n; i += 1) diffSum += Math.abs(luma[i] - prevLuma[i]);
          deltaLuma = diffSum / (n * 255);
          if (deltaLuma > 0.22) {
            sceneCuts.push({ time: t, deltaLuma: +deltaLuma.toFixed(3) });
          }
          if (deltaLuma < 0.015) {
            if (staticStart === null) staticStart = samples[samples.length - 1]?.time ?? t;
          } else if (staticStart !== null) {
            if (t - staticStart >= stepSec * 1.5) {
              staticStretches.push({ start: staticStart, end: t, duration: +(t - staticStart).toFixed(2) });
            }
            staticStart = null;
          }
        }
        prevLuma = luma;

        samples.push({
          time: t,
          brightness: +mean.toFixed(1),
          contrast: +contrast.toFixed(1),
          sharpness: +sharpness.toFixed(2),
          deltaLuma: +deltaLuma.toFixed(3),
        });
      }
      if (staticStart !== null && samples.length) {
        const endT = samples[samples.length - 1].time;
        if (endT - staticStart >= stepSec * 1.5) {
          staticStretches.push({ start: staticStart, end: endT, duration: +(endT - staticStart).toFixed(2) });
        }
      }
    } finally {
      state.currentTime = origTime;
      renderer.render(origTime, false, state.previewMuted);
    }

    const avgBrightness = samples.reduce((a, s) => a + s.brightness, 0) / Math.max(1, samples.length);
    const avgContrast = samples.reduce((a, s) => a + s.contrast, 0) / Math.max(1, samples.length);
    const avgSharpness = samples.reduce((a, s) => a + s.sharpness, 0) / Math.max(1, samples.length);

    return {
      ok: true,
      sampleCount: samples.length,
      stepSec: +stepSec.toFixed(2),
      sceneCuts,
      staticStretches,
      qualitySummary: {
        avgBrightness: +avgBrightness.toFixed(1),
        avgContrast: +avgContrast.toFixed(1),
        avgSharpness: +avgSharpness.toFixed(2),
        exposureAssessment: avgBrightness < 45 ? 'underexposed' : avgBrightness > 215 ? 'overexposed' : 'balanced',
        contrastAssessment: avgContrast < 28 ? 'flat' : avgContrast > 85 ? 'high-contrast' : 'balanced',
      },
      samples,
    };
  }

  function insertClipOnTimeline(clip) {
    const state = bridge.getState();
    const root = bridge.workspaceRoot?.();
    if (root?.children) {
      clip.start = Math.max(0, (state.currentTime || 0) - (bridge.startOf?.(root) || 0) + (root.trimStart || 0));
      clip.sourceTrack = clip.track;
      clip.sourceTrackMeta = structuredClone(state.project.tracks?.[clip.track] || {});
      root.children.unshift(clip);
    } else {
      state.project.clips.push(clip);
    }
    bridge.choose?.(clip);
    state.selectedClipId = clip.id;
  }

  function findNextEndOnTrack(trackId) {
    const clips = bridge.getState().project?.clips || [];
    return clips
      .filter((c) => c.track === trackId)
      .reduce((max, c) => Math.max(max, (c.start || 0) + (c.duration || 0)), 0);
  }

  function ensureTrackExists(trackId) {
    const state = bridge.getState();
    const project = state.project;
    if (!project.tracks) project.tracks = {};
    if (!project.trackOrder) project.trackOrder = Object.keys(project.tracks);
    if (!project.tracks[trackId]) {
      const kind = trackId.startsWith('audio') ? 'audio' : trackId.startsWith('text') ? 'text' : 'video';
      project.tracks[trackId] = {
        id: trackId,
        label: trackId,
        kind,
        muted: false,
        hidden: false,
        locked: false,
        blendMode: 'source-over',
      };
      project.trackOrder.push(trackId);
    }
  }

  function editClipTimeline(args = {}) {
    const state = bridge.getState();
    const action = args.action;
    const clip = resolveClip(bridge, args.clipId);
    if (!clip) return { ok: false, error: 'Target clip not found.' };

    const owner = bridge.ownerOf?.(clip) || state.project.clips;
    const absStart = bridge.startOf?.(clip) ?? clip.start;

    if (action === 'select') {
      bridge.choose?.(clip);
      state.selectedClipId = clip.id;
      refreshUI();
      return { ok: true, action, clipId: clip.id, label: clip.label };
    }

    if (action === 'split') {
      const splitTime = Number(args.time ?? state.currentTime);
      const localOffset = splitTime - absStart;
      if (!(localOffset > 0.05 && localOffset < clip.duration - 0.05)) {
        return {
          ok: false,
          error: `Split time ${splitTime.toFixed(2)}s must lie inside clip "${clip.label}" [${absStart.toFixed(2)}s, ${(absStart + clip.duration).toFixed(2)}s].`,
        };
      }
      const right = copyClip(clip, uid);
      right.start = +(clip.start + localOffset).toFixed(3);
      right.duration = +(clip.duration - localOffset).toFixed(3);
      right.trimStart = +((clip.trimStart || 0) + localOffset * (clip.speed || 1)).toFixed(3);
      right.motionOffset = +((clip.motionOffset || 0) + localOffset).toFixed(3);
      right.transitionIn = { type: 'none', duration: 0.5 };
      clip.duration = +localOffset.toFixed(3);
      const idx = owner.indexOf(clip);
      owner.splice(idx + 1, 0, right);
      bridge.choose?.(right);
      state.selectedClipId = right.id;
      refreshUI();
      return {
        ok: true,
        action,
        leftClip: { id: clip.id, start: clip.start, duration: clip.duration },
        rightClip: { id: right.id, start: right.start, duration: right.duration },
      };
    }

    if (action === 'trim') {
      if (args.trimStart !== undefined) {
        const nextTrim = Math.max(0, Number(args.trimStart) || 0);
        const delta = nextTrim - (clip.trimStart || 0);
        clip.trimStart = +nextTrim.toFixed(3);
        if (args.duration === undefined && clip.duration - delta / (clip.speed || 1) >= 0.2) {
          clip.duration = +(clip.duration - delta / (clip.speed || 1)).toFixed(3);
        }
      }
      if (args.duration !== undefined) {
        const maxDur = clip.mediaType === 'video' || clip.mediaType === 'audio'
          ? Math.max(0.2, ((clip.sourceDuration || (clip.duration * (clip.speed || 1))) - (clip.trimStart || 0)) / Math.max(0.25, clip.speed || 1))
          : 600;
        clip.duration = +clamp(Number(args.duration) || clip.duration, 0.2, maxDur).toFixed(3);
      }
      refreshUI();
      return { ok: true, action, clipId: clip.id, trimStart: clip.trimStart || 0, duration: clip.duration };
    }

    if (action === 'delete' || action === 'ripple_delete') {
      const idx = owner.indexOf(clip);
      if (idx < 0) return { ok: false, error: 'Clip not found in track owner list.' };
      const removedStart = clip.start;
      const removedDur = clip.duration;
      const removedTrack = clip.track;
      owner.splice(idx, 1);

      if (action === 'ripple_delete' || state.rippleMode) {
        for (const peer of owner) {
          if ((state.rippleAllTracks || peer.track === removedTrack) && peer.start >= removedStart + removedDur - 0.05) {
            peer.start = Math.max(0, +(peer.start - removedDur).toFixed(3));
          }
        }
      }
      if (state.selectedClipId === clip.id) {
        state.selectedClipId = owner[0]?.id || null;
      }
      refreshUI();
      return { ok: true, action, removedClipId: clip.id, label: clip.label };
    }

    if (action === 'move') {
      if (args.newStart !== undefined) {
        clip.start = Math.max(0, +Number(args.newStart).toFixed(3));
      }
      if (args.track) {
        ensureTrackExists(args.track);
        clip.track = args.track;
      }
      refreshUI();
      return { ok: true, action, clipId: clip.id, start: clip.start, track: clip.track };
    }

    if (action === 'duplicate') {
      const copy = copyClip(clip, uid);
      copy.start = args.newStart !== undefined
        ? Math.max(0, +Number(args.newStart).toFixed(3))
        : +(clip.start + clip.duration).toFixed(3);
      if (args.track) {
        ensureTrackExists(args.track);
        copy.track = args.track;
      }
      if (args.duration !== undefined && Number.isFinite(Number(args.duration))) {
        copy.duration = Math.max(0.2, +Number(args.duration).toFixed(3));
      }
      owner.push(copy);
      bridge.choose?.(copy);
      state.selectedClipId = copy.id;
      refreshUI();
      return { ok: true, action, newClipId: copy.id, start: copy.start, track: copy.track };
    }

    if (action === 'freeze_frame') {
      const t = Number(args.time ?? state.currentTime);
      const freeze = copyClip(clip, uid);
      freeze.label = `${clip.label || 'Frame'} (Freeze)`;
      freeze.start = +(clip.start + clip.duration).toFixed(3);
      freeze.duration = 3.0;
      freeze.trimStart = +((clip.trimStart || 0) + Math.max(0, t - absStart) * (clip.speed || 1)).toFixed(3);
      freeze.effectPreset = 'frameFreeze';
      freeze.effectStack = ['frameFreeze'];
      owner.push(freeze);
      bridge.choose?.(freeze);
      state.selectedClipId = freeze.id;
      refreshUI();
      return { ok: true, action, freezeClipId: freeze.id, start: freeze.start, duration: freeze.duration };
    }

    if (action === 'detach_audio') {
      if (clip.mediaType !== 'video') {
        return { ok: false, error: 'detach_audio requires a video clip.' };
      }
      const audioTrack = state.project.trackOrder?.find((t) => t.startsWith('audio')) || 'audio';
      ensureTrackExists(audioTrack);
      const audioClip = {
        id: uid('audio'),
        assetId: clip.assetId,
        label: `${clip.label || 'Video'} (Audio)`,
        mediaType: 'audio',
        track: audioTrack,
        start: clip.start,
        duration: clip.duration,
        sourceDuration: clip.sourceDuration,
        trimStart: clip.trimStart || 0,
        volume: clip.volume ?? 1,
        muted: false,
        speed: clip.speed ?? 1,
        fadeIn: clip.fadeIn || 0,
        fadeOut: clip.fadeOut || 0,
      };
      clip.muted = true;
      owner.push(audioClip);
      bridge.choose?.(audioClip);
      state.selectedClipId = audioClip.id;
      refreshUI();
      return { ok: true, action, audioClipId: audioClip.id, mutedVideoClipId: clip.id };
    }

    if (action === 'set_track') {
      if (!args.track) return { ok: false, error: 'set_track requires track parameter.' };
      ensureTrackExists(args.track);
      clip.track = args.track;
      refreshUI();
      return { ok: true, action, clipId: clip.id, track: clip.track };
    }

    if (action === 'merge_next') {
      const nextPeer = owner
        .filter((c) => c.track === clip.track && c.id !== clip.id && c.start >= clip.start + clip.duration - 0.5)
        .sort((a, b) => a.start - b.start)[0];
      if (!nextPeer) {
        return { ok: false, error: `No adjacent next clip on track "${clip.track}" to merge with "${clip.label}".` };
      }
      clip.duration = +Math.max(clip.duration, (nextPeer.start + nextPeer.duration) - clip.start).toFixed(3);
      owner.splice(owner.indexOf(nextPeer), 1);
      refreshUI();
      return { ok: true, action, mergedClipId: clip.id, removedClipId: nextPeer.id, newDuration: clip.duration };
    }

    return { ok: false, error: `Unknown edit_clip_timeline action: ${action}` };
  }

  function organizeAndSyncTimeline(args = {}) {
    const state = bridge.getState();
    const project = state.project;
    const action = args.action;

    if (action === 'close_gaps') {
      const targetTracks = args.track
        ? [args.track]
        : (project.trackOrder || []).filter((t) => (project.clips || []).some((c) => c.track === t));
      let gapsClosed = 0;
      let totalTimeRemoved = 0;

      for (const tid of targetTracks) {
        const trackClips = (project.clips || [])
          .filter((c) => c.track === tid)
          .sort((a, b) => a.start - b.start);
        if (!trackClips.length) continue;
        let cursor = 0;
        for (const c of trackClips) {
          const gap = c.start - cursor;
          if (gap > 0.05) {
            c.start = +cursor.toFixed(3);
            gapsClosed += 1;
            totalTimeRemoved += gap;
          }
          cursor = c.start + c.duration;
        }
      }
      refreshUI();
      return { ok: true, action, gapsClosed, totalTimeRemoved: +totalTimeRemoved.toFixed(3) };
    }

    if (action === 'align_to_beats') {
      const beats = Array.isArray(args.beatTimes) ? args.beatTimes.map(Number).filter(Number.isFinite).sort((a, b) => a - b) : [];
      if (!beats.length) return { ok: false, error: 'align_to_beats requires a non-empty beatTimes array.' };
      const targetTracks = args.track ? [args.track] : ['video', 'overlay'];
      const aligned = [];

      for (const tid of targetTracks) {
        const trackClips = (project.clips || [])
          .filter((c) => c.track === tid)
          .sort((a, b) => a.start - b.start);
        let prevEnd = 0;
        for (const c of trackClips) {
          let bestBeat = null;
          let bestDist = 0.45;
          for (const b of beats) {
            const dist = Math.abs(b - c.start);
            if (dist < bestDist) {
              bestDist = dist;
              bestBeat = b;
            }
          }
          if (bestBeat !== null && bestBeat >= prevEnd - 0.02) {
            const snapped = Math.max(prevEnd, +bestBeat.toFixed(3));
            if (Math.abs(snapped - c.start) > 0.01) {
              c.start = snapped;
              aligned.push({ clipId: c.id, label: c.label, newStart: snapped });
            }
          }
          prevEnd = c.start + c.duration;
        }
      }
      refreshUI();
      return { ok: true, action, alignedCount: aligned.length, aligned };
    }

    if (action === 'add_track') {
      const kind = args.trackKind || 'video';
      let id;
      if (typeof bridge.addTimelineTrack === 'function') {
        id = bridge.addTimelineTrack(kind, null, { recordHistory: false, refresh: false });
      } else {
        id = `${kind}_${Date.now().toString(36)}`;
        ensureTrackExists(id);
      }
      refreshUI();
      return { ok: true, action, trackId: id, kind };
    }

    if (action === 'add_marker') {
      project.markers = project.markers || [];
      const marker = {
        id: uid('mk'),
        time: +Math.max(0, Number(args.time ?? state.currentTime ?? 0)).toFixed(2),
        color: args.markerColor || '#f7c948',
        label: args.markerLabel || `Marker ${project.markers.length + 1}`,
      };
      project.markers.push(marker);
      project.markers.sort((a, b) => a.time - b.time);
      refreshUI();
      return { ok: true, action, marker };
    }

    if (action === 'sync_audio_to_video') {
      const clips = project.clips || [];
      const videos = clips.filter((c) => c.mediaType === 'video' && c.assetId);
      const audios = clips.filter((c) => c.mediaType === 'audio' && c.assetId);
      const synced = [];
      for (const v of videos) {
        const match = audios.find((a) => a.assetId === v.assetId);
        if (!match) continue;
        match.start = v.start;
        match.trimStart = v.trimStart || 0;
        match.speed = v.speed ?? 1;
        v.muted = true;
        synced.push({ videoClipId: v.id, audioClipId: match.id, start: v.start });
      }
      refreshUI();
      return { ok: true, action, syncedCount: synced.length, synced };
    }

    if (action === 'balance_tracks') {
      const clips = project.clips || [];
      const adjusted = [];
      const hasDedicatedAudio = clips.some((c) => c.mediaType === 'audio' && !c.muted);
      for (const c of clips) {
        if (c.muted) continue;
        if (c.mediaType === 'audio') {
          const isMusicOrSfx = c.label?.toLowerCase().includes('beat')
            || c.label?.toLowerCase().includes('night drive')
            || c.label?.toLowerCase().includes('ambient')
            || c.track !== 'audio';
          const targetVol = hasDedicatedAudio && isMusicOrSfx ? 0.55 : 0.9;
          c.volume = targetVol;
          c.audioDsp = { ...(c.audioDsp || {}), gain: 0, compressor: Math.max(c.audioDsp?.compressor || 0, 20) };
          adjusted.push({ clipId: c.id, label: c.label, volume: targetVol });
        } else if (c.mediaType === 'video') {
          c.volume = 0.95;
          c.audioDsp = { ...(c.audioDsp || {}), gain: Math.min(c.audioDsp?.gain ?? 0, 3) };
          adjusted.push({ clipId: c.id, label: c.label, volume: 0.95 });
        }
      }
      refreshUI();
      return { ok: true, action, adjustedCount: adjusted.length, adjusted };
    }

    if (action === 'beat_cut_flash') {
      const target = resolveClip(bridge, args.clipId, (c) => c.mediaType !== 'audio');
      if (!target) return { ok: false, error: 'Target visual clip not found for beat_cut_flash.' };
      const owner = bridge.ownerOf?.(target) || project.clips;
      const res = beatSplitAndAnimateClip({
        clip: target,
        owner,
        bpm: Number(args.bpm ?? 132) || 132,
        framesPerCut: Number(args.framesPerCut ?? 0) || 0,
        mode: args.beatMode || 'velocity',
        uidFn: uid,
      });
      refreshUI();
      return { ok: true, action, slicesCreated: res.slicesCreated, sliceIds: res.sliceIds, intervalSec: res.intervalSec };
    }

    return { ok: false, error: `Unknown organize_and_sync_timeline action: ${action}` };
  }

  function transformAndCropClip(args = {}) {
    const state = bridge.getState();
    let ratioUpdated = null;
    if (args.aspectRatio && ASPECT_RATIOS[args.aspectRatio]) {
      state.project.aspectRatio = args.aspectRatio;
      bridge.syncViewportAspectRatio?.();
      ratioUpdated = args.aspectRatio;
    }

    const hasClipParams = [
      'x', 'y', 'scale', 'rotation', 'opacity',
      'cropLeft', 'cropRight', 'cropTop', 'cropBottom',
      'centerOnSubject', 'blendMode', 'clipId',
    ].some((k) => args[k] !== undefined);

    if (!hasClipParams && ratioUpdated) {
      refreshUI();
      return { ok: true, aspectRatio: ratioUpdated };
    }

    const clip = resolveClip(bridge, args.clipId);
    if (!clip) return { ok: false, error: 'Target clip not found.' };

    if (args.centerOnSubject) {
      clip.x = 0;
      clip.y = 0;
      if ((clip.scale ?? 100) < 50) clip.scale = 100;
    }
    if (args.x !== undefined) clip.x = +Number(args.x).toFixed(2);
    if (args.y !== undefined) clip.y = +Number(args.y).toFixed(2);
    if (args.scale !== undefined) clip.scale = clamp(Number(args.scale), 5, 400);
    if (args.rotation !== undefined) clip.rotation = Number(args.rotation);
    if (args.opacity !== undefined) clip.opacity = clamp(Number(args.opacity), 0, 1);
    if (args.blendMode !== undefined) clip.blendMode = args.blendMode;

    if (
      args.cropLeft !== undefined
      || args.cropRight !== undefined
      || args.cropTop !== undefined
      || args.cropBottom !== undefined
    ) {
      const prev = clip.crop || { left: 0, right: 0, top: 0, bottom: 0 };
      const left = clamp(Number(args.cropLeft ?? prev.left ?? 0), 0, 45);
      const right = clamp(Number(args.cropRight ?? prev.right ?? 0), 0, Math.max(0, 95 - left));
      const top = clamp(Number(args.cropTop ?? prev.top ?? 0), 0, 45);
      const bottom = clamp(Number(args.cropBottom ?? prev.bottom ?? 0), 0, Math.max(0, 95 - top));
      clip.crop = { left, right, top, bottom };
    }

    refreshUI();
    return {
      ok: true,
      clipId: clip.id,
      aspectRatio: ratioUpdated || state.project.aspectRatio,
      x: clip.x ?? 0,
      y: clip.y ?? 0,
      scale: clip.scale ?? 100,
      rotation: clip.rotation ?? 0,
      opacity: clip.opacity ?? 1,
      crop: clip.crop || null,
      blendMode: clip.blendMode || 'source-over',
    };
  }

  function setSpeedAndAnimation(args = {}) {
    const clip = resolveClip(bridge, args.clipId);
    if (!clip) return { ok: false, error: 'Target clip not found.' };

    if (args.speed !== undefined) {
      if (typeof bridge.applyClipSpeed === 'function') {
        bridge.applyClipSpeed(clip, Number(args.speed));
      } else {
        const oldSpeed = Math.max(0.1, clip.speed ?? 1);
        const clamped = clamp(Number(args.speed) || 1, 0.25, 4);
        const span = clip.duration * oldSpeed;
        clip.speed = clamped;
        clip.duration = Math.max(0.2, +(span / clamped).toFixed(3));
      }
    }
    if (args.speedRamp !== undefined) clip.speedRamp = args.speedRamp;
    if (args.animIn !== undefined) clip.animIn = args.animIn;
    if (args.animLoop !== undefined) clip.animLoop = args.animLoop;
    if (args.animOut !== undefined) clip.animOut = args.animOut;
    if (args.animInDur !== undefined) clip.animInDur = clamp(Number(args.animInDur) || 0.6, 0.1, 5);
    if (args.animOutDur !== undefined) clip.animOutDur = clamp(Number(args.animOutDur) || 0.6, 0.1, 5);
    if (args.fadeIn !== undefined) clip.fadeIn = clamp(Number(args.fadeIn) || 0, 0, clip.duration * 0.5);
    if (args.fadeOut !== undefined) clip.fadeOut = clamp(Number(args.fadeOut) || 0, 0, clip.duration * 0.5);

    if (args.clearKeyframes) {
      clearClipKeyframes(clip);
    }
    let appliedKeyframePreset = null;
    if (args.keyframePreset) {
      appliedKeyframePreset = applyKeyframePreset(clip, String(args.keyframePreset), {
        replaceExisting: !args.stackKeyframes,
        intensity: args.keyframeIntensity ?? 1,
        durationScale: args.keyframeDurationScale ?? 1,
      });
    }

    if (args.keyframe && args.keyframe.prop) {
      const kf = args.keyframe;
      if (kf.clearProp) {
        if (clip.keyframes) delete clip.keyframes[kf.prop];
      } else if (kf.value !== undefined) {
        setKey(clip, kf.prop, Math.max(0, Number(kf.time ?? 0)), Number(kf.value));
      }
    }

    refreshUI();
    return {
      ok: true,
      clipId: clip.id,
      speed: clip.speed ?? 1,
      speedRamp: clip.speedRamp || 'none',
      animIn: clip.animIn || 'none',
      animLoop: clip.animLoop || 'none',
      animOut: clip.animOut || 'none',
      fadeIn: clip.fadeIn ?? 0,
      fadeOut: clip.fadeOut ?? 0,
      keyframePreset: appliedKeyframePreset || clip.activeKeyframePreset || null,
      keyframeProps: clip.keyframes ? Object.keys(clip.keyframes) : [],
    };
  }

  function applyVisualLook(args = {}) {
    const clip = resolveClip(bridge, args.clipId, (c) => c.mediaType !== 'audio');
    if (!clip) return { ok: false, error: 'Target visual clip not found.' };

    if (args.matchReferenceClipId) {
      const ref = findClipRecursive(bridge.getState().project?.clips || [], args.matchReferenceClipId);
      if (!ref) return { ok: false, error: `Reference clip "${args.matchReferenceClipId}" not found.` };
      const gradeFields = [
        'filterPreset', 'effectPreset', 'exposure', 'contrast', 'saturation',
        'temperature', 'tint', 'vibrance', 'highlights', 'shadows',
        'whites', 'blacks', 'gamma', 'gain', 'offset', 'hue',
      ];
      for (const f of gradeFields) {
        if (ref[f] !== undefined) clip[f] = ref[f];
      }
      clip.filterStack = Array.isArray(ref.filterStack) ? [...ref.filterStack] : (ref.filterPreset && ref.filterPreset !== 'none' ? [ref.filterPreset] : []);
      clip.effectStack = Array.isArray(ref.effectStack) ? [...ref.effectStack] : (ref.effectPreset && ref.effectPreset !== 'none' ? [ref.effectPreset] : []);
    }

    if (args.presetName && LOOK_PRESETS[args.presetName]) {
      const preset = LOOK_PRESETS[args.presetName];
      Object.assign(clip, {
        ...preset,
        effectStack: [...preset.effectStack],
        effectPreset: preset.effectStack.at(-1) || 'none',
        filterStack: preset.filterPreset && preset.filterPreset !== 'none' ? [preset.filterPreset] : [],
      });
    }

    if (args.filterPreset !== undefined) {
      const valid = FILTERS.some((f) => f.id === args.filterPreset) ? args.filterPreset : 'none';
      clip.filterPreset = valid;
      clip.filterStack = valid === 'none' ? [] : [valid];
    }

    if (Array.isArray(args.effectIds)) {
      const validSet = new Set(EFFECTS.map((e) => e.id));
      const clean = args.effectIds.filter((id) => id && id !== 'none' && validSet.has(id));
      clip.effectStack = clean;
      clip.effectPreset = clean.at(-1) || 'none';
    }

    if (args.transitionInType !== undefined || args.transitionInDur !== undefined) {
      const validTr = TRANSITIONS.some((t) => t.id === args.transitionInType)
        ? args.transitionInType
        : (clip.transitionIn?.type || 'none');
      const dur = clamp(Number(args.transitionInDur ?? clip.transitionIn?.duration ?? 0.6), 0.2, 6.0);
      clip.transitionIn = { type: validTr, duration: dur };
    }

    if (args.customColor !== undefined) {
      clip.customColor = String(args.customColor);
    }

    const numericFields = [
      'exposure', 'contrast', 'saturation', 'temperature', 'tint',
      'vibrance', 'highlights', 'shadows', 'whites', 'blacks',
      'gamma', 'gain', 'offset', 'hue',
    ];
    for (const f of numericFields) {
      if (args[f] !== undefined && Number.isFinite(Number(args[f]))) {
        clip[f] = Number(args[f]);
      }
    }

    refreshUI();
    return {
      ok: true,
      clipId: clip.id,
      label: clip.label,
      filterPreset: clip.filterPreset || 'none',
      effectStack: clip.effectStack || [],
      transitionIn: clip.transitionIn || { type: 'none', duration: 0.5 },
      grading: {
        exposure: clip.exposure ?? 100,
        contrast: clip.contrast ?? 100,
        saturation: clip.saturation ?? 100,
        temperature: clip.temperature ?? 0,
        vibrance: clip.vibrance ?? 0,
      },
    };
  }

  function addOrEditText(args = {}) {
    const state = bridge.getState();
    const action = args.action || 'add';
    const regionPos = args.region && REGION_COORDS[args.region] ? REGION_COORDS[args.region] : null;
    const stylePreset = TEXT_STYLES_CATALOG.find((s) => s.id === args.stylePreset) || TEXT_STYLES_CATALOG[0];

    if (action === 'add') {
      const track = args.track || (state.project.tracks?.text ? 'text' : (state.project.trackOrder?.find((t) => t.startsWith('text')) || 'text'));
      ensureTrackExists(track);
      const start = Math.max(0, Number(args.start ?? state.currentTime ?? 0));
      const duration = clamp(Number(args.duration ?? 4.5), 0.3, 300);
      const content = args.content !== undefined ? String(args.content) : stylePreset.content;
      const x = args.x !== undefined ? Number(args.x) : (regionPos ? regionPos.x : 0);
      const y = args.y !== undefined ? Number(args.y) : (regionPos ? regionPos.y : (stylePreset.y ?? 0));

      const clip = {
        id: uid('text'),
        label: (content.split('\n')[0] || stylePreset.label || 'Text').slice(0, 32),
        mediaType: 'text',
        track,
        start: +start.toFixed(3),
        duration: +duration.toFixed(3),
        x,
        y,
        scale: 100,
        rotation: 0,
        opacity: 1,
        fadeIn: 0.25,
        fadeOut: 0.25,
        animIn: args.animIn || 'none',
        animLoop: 'none',
        animOut: args.animOut || 'none',
        animInDur: 0.6,
        animOutDur: 0.6,
        transitionIn: { type: 'none', duration: 0.5 },
        text: {
          content,
          secondaryText: args.secondaryText || '',
          stylePreset: stylePreset.id,
          fontFamily: args.fontFamily
            ? resolveFontFamily(args.fontFamily)
            : (stylePreset.id === 'typewriter' ? FONT_OPTIONS[3].value : FONT_OPTIONS[0].value),
          fontSize: Number(args.fontSize ?? stylePreset.fontSize ?? 48),
          lineHeight: Number(args.lineHeight ?? 1.24),
          fontWeight: String(args.fontWeight ?? '700'),
          italic: Boolean(args.italic),
          align: args.align || 'center',
          color: args.color || stylePreset.color || '#ffffff',
          bgEnabled: args.bgEnabled !== undefined ? Boolean(args.bgEnabled) : Boolean(stylePreset.bgEnabled),
          bgColor: args.bgColor || stylePreset.bgColor || '#14141d',
          outlineWidth: Number(args.outlineWidth ?? stylePreset.outlineWidth ?? 0),
          outlineColor: args.outlineColor || stylePreset.outlineColor || '#090911',
          shadowBlur: Number(args.shadowBlur ?? stylePreset.shadowBlur ?? 0),
          animation: stylePreset.animation || 'fade',
        },
      };
      insertClipOnTimeline(clip);
      refreshUI();
      return { ok: true, action: 'add', clipId: clip.id, start: clip.start, duration: clip.duration, x: clip.x, y: clip.y, text: clip.text };
    }

    const clip = resolveClip(bridge, args.clipId, (c) => c.mediaType === 'text' || Boolean(c.text));
    if (!clip) return { ok: false, error: 'No text clip found to update.' };
    if (!clip.text) clip.text = { content: clip.label || 'Text', fontSize: 48, color: '#ffffff' };

    if (args.stylePreset) {
      const sp = TEXT_STYLES_CATALOG.find((s) => s.id === args.stylePreset);
      if (sp) {
        clip.text.stylePreset = sp.id;
        clip.text.fontSize = sp.fontSize;
        clip.text.color = sp.color;
        clip.text.bgEnabled = Boolean(sp.bgEnabled);
        if (sp.bgColor) clip.text.bgColor = sp.bgColor;
        clip.text.outlineWidth = sp.outlineWidth || 0;
        if (sp.outlineColor) clip.text.outlineColor = sp.outlineColor;
        clip.text.shadowBlur = sp.shadowBlur || 0;
        clip.text.animation = sp.animation || 'fade';
      }
    }
    if (args.content !== undefined) {
      clip.text.content = String(args.content);
      clip.label = (clip.text.content.split('\n')[0] || 'Text').slice(0, 32);
    }
    if (args.secondaryText !== undefined) clip.text.secondaryText = String(args.secondaryText);
    if (args.start !== undefined) clip.start = Math.max(0, +Number(args.start).toFixed(3));
    if (args.duration !== undefined) clip.duration = clamp(Number(args.duration) || clip.duration, 0.2, 300);
    if (regionPos) {
      clip.x = regionPos.x;
      clip.y = regionPos.y;
    }
    if (args.x !== undefined) clip.x = Number(args.x);
    if (args.y !== undefined) clip.y = Number(args.y);
    if (args.fontFamily !== undefined) clip.text.fontFamily = resolveFontFamily(args.fontFamily);
    if (args.fontSize !== undefined) clip.text.fontSize = Number(args.fontSize);
    if (args.lineHeight !== undefined) clip.text.lineHeight = Number(args.lineHeight);
    if (args.fontWeight !== undefined) clip.text.fontWeight = String(args.fontWeight);
    if (args.italic !== undefined) clip.text.italic = Boolean(args.italic);
    if (args.align !== undefined) clip.text.align = args.align;
    if (args.color !== undefined) clip.text.color = args.color;
    if (args.bgEnabled !== undefined) clip.text.bgEnabled = Boolean(args.bgEnabled);
    if (args.bgColor !== undefined) {
      clip.text.bgEnabled = true;
      clip.text.bgColor = args.bgColor;
    }
    if (args.outlineWidth !== undefined) clip.text.outlineWidth = Number(args.outlineWidth);
    if (args.outlineColor !== undefined) clip.text.outlineColor = args.outlineColor;
    if (args.shadowBlur !== undefined) clip.text.shadowBlur = Number(args.shadowBlur);
    if (args.animIn !== undefined) clip.animIn = args.animIn;
    if (args.animOut !== undefined) clip.animOut = args.animOut;

    refreshUI();
    return { ok: true, action: 'update', clipId: clip.id, x: clip.x, y: clip.y, start: clip.start, duration: clip.duration, text: clip.text };
  }

  async function addElementMediaOrSfx(args = {}) {
    const state = bridge.getState();
    const kind = args.kind;
    const q = String(args.idOrQuery || '').trim().toLowerCase();
    const start = args.start !== undefined ? Math.max(0, Number(args.start)) : Math.max(0, state.currentTime || 0);

    if (kind === 'template') {
      const tpl = PROJECT_TEMPLATES.find((t) => t.id.toLowerCase() === q || t.name.toLowerCase().includes(q)) || PROJECT_TEMPLATES[0];
      if (typeof bridge.applyStarterTemplate === 'function') {
        await bridge.applyStarterTemplate(tpl);
        return { ok: true, kind, templateId: tpl.id, name: tpl.name };
      }
      return { ok: false, error: 'applyStarterTemplate is not available on bridge.' };
    }

    if (kind === 'sfx') {
      const sfx = SOUND_EFFECTS_LIST.find((s) => s.id.toLowerCase() === q || s.label.toLowerCase().includes(q)) || SOUND_EFFECTS_LIST[0];
      const url = getSoundEffectWavUrl(sfx.id);
      const res = await fetch(url);
      const blob = await res.blob();
      const file = new File([blob], `${sfx.label}.wav`, { type: 'audio/wav' });
      const asset = await importLocalFile(file);
      state.project.mediaLibrary.push(asset);
      const track = args.track || 'audio';
      ensureTrackExists(track);
      const clip = {
        id: uid('clip'),
        assetId: asset.id,
        label: args.label || sfx.label,
        mediaType: 'audio',
        track,
        start: +start.toFixed(3),
        duration: args.duration ? Number(args.duration) : (asset.duration || sfx.duration),
        sourceDuration: asset.duration || sfx.duration,
        trimStart: 0,
        volume: 1,
        muted: false,
        speed: 1,
        fadeIn: 0,
        fadeOut: 0,
      };
      insertClipOnTimeline(clip);
      refreshUI();
      return { ok: true, kind, sfxId: sfx.id, clipId: clip.id, start: clip.start, duration: clip.duration };
    }

    if (kind === 'music') {
      const item = CONTENT_LIBRARY_ITEMS.music.find((m) => m.id.toLowerCase() === q || m.label.toLowerCase().includes(q)) || CONTENT_LIBRARY_ITEMS.music[0];
      const asset = await generateSynthAudioAsset(item.id);
      state.project.mediaLibrary.push(asset);
      const track = args.track || 'audio';
      ensureTrackExists(track);
      const clip = {
        id: uid('clip'),
        assetId: asset.id,
        label: args.label || item.label,
        mediaType: 'audio',
        track,
        start: +start.toFixed(3),
        duration: args.duration ? Number(args.duration) : (asset.duration || item.duration),
        sourceDuration: asset.duration || item.duration,
        trimStart: 0,
        volume: 0.85,
        muted: false,
        speed: 1,
        fadeIn: 0.2,
        fadeOut: 0.3,
      };
      insertClipOnTimeline(clip);
      refreshUI();
      return { ok: true, kind, musicId: item.id, clipId: clip.id, start: clip.start, duration: clip.duration };
    }

    if (kind === 'shape') {
      const item = CONTENT_LIBRARY_ITEMS.shapes.find((s) => s.id.toLowerCase() === q || s.label.toLowerCase().includes(q)) || CONTENT_LIBRARY_ITEMS.shapes[0];
      const asset = await generateShapeStickerAsset(item.id);
      state.project.mediaLibrary.push(asset);
      const track = args.track || 'overlay';
      ensureTrackExists(track);
      const clip = {
        id: uid('clip'),
        assetId: asset.id,
        label: args.label || item.label,
        mediaType: 'image',
        track,
        start: +start.toFixed(3),
        duration: args.duration ? Number(args.duration) : 4.0,
        sourceDuration: 4.0,
        trimStart: 0,
        x: args.x ?? 0,
        y: args.y ?? 0,
        scale: 100,
        rotation: 0,
        opacity: 1,
        blendMode: 'source-over',
        filterPreset: 'none',
        effectPreset: 'none',
        transitionIn: { type: 'none', duration: 0.5 },
      };
      insertClipOnTimeline(clip);
      refreshUI();
      return { ok: true, kind, shapeId: item.id, clipId: clip.id, start: clip.start };
    }

    if (kind === 'background') {
      const item = CONTENT_LIBRARY_ITEMS.backgrounds.find((b) => b.id.toLowerCase() === q || b.label.toLowerCase().includes(q)) || CONTENT_LIBRARY_ITEMS.backgrounds[0];
      const asset = await generateSampleVisualClip(item.id);
      state.project.mediaLibrary.push(asset);
      const track = args.track || 'video';
      ensureTrackExists(track);
      const clipStart = args.start !== undefined ? start : findNextEndOnTrack(track);
      const clip = {
        id: uid('clip'),
        assetId: asset.id,
        label: args.label || item.label,
        mediaType: 'image',
        track,
        start: +clipStart.toFixed(3),
        duration: args.duration ? Number(args.duration) : 5.0,
        sourceDuration: 5.0,
        trimStart: 0,
        x: args.x ?? 0,
        y: args.y ?? 0,
        scale: 100,
        rotation: 0,
        opacity: 1,
        blendMode: 'source-over',
        filterPreset: 'none',
        effectPreset: 'none',
        transitionIn: { type: 'none', duration: 0.5 },
      };
      insertClipOnTimeline(clip);
      refreshUI();
      return { ok: true, kind, backgroundId: item.id, clipId: clip.id, start: clip.start };
    }

    if (kind === 'starter_intro') {
      const st = STARTER_INTROS.find((s) => s.id.toLowerCase() === q || s.label.toLowerCase().includes(q)) || STARTER_INTROS[0];
      return addOrEditText({
        action: 'add',
        stylePreset: st.textStyle === 'lowerThird' ? 'subtitle' : (st.textStyle === 'typewriter' ? 'typewriter' : 'creator'),
        content: st.text,
        start,
        duration: args.duration ?? 3.8,
        track: args.track || 'text',
        x: args.x,
        y: args.y,
        animIn: st.animIn,
        animOut: st.animOut,
      });
    }

    // Element-data driven clips: emoji, callout, rawr_intro
    let elementData;
    let defaultLabel = 'Element';
    let defaultDur = 3.5;

    if (kind === 'emoji') {
      const em = ANIMATED_EMOJIS.find((e) => e.id.toLowerCase() === q || e.char === args.idOrQuery || e.name.toLowerCase().includes(q))
        || (args.idOrQuery && /\p{Emoji}/u.test(args.idOrQuery) ? { char: args.idOrQuery, name: args.idOrQuery } : ANIMATED_EMOJIS[0]);
      elementData = { kind: 'emoji', char: em.char };
      defaultLabel = `${em.char} Emoji`;
    } else if (kind === 'viral_hud') {
      const hud = VIRAL_HUD_ELEMENTS.find((h) => h.id.toLowerCase() === q || h.label.toLowerCase().includes(q)) || VIRAL_HUD_ELEMENTS[0];
      elementData = {
        kind: 'viralHud',
        hudId: hud.id,
        eras: Array.isArray(args.eras) && args.eras.length >= 2 ? args.eras : hud.eras,
        text: args.customText || hud.text,
        topLeft: args.customText || hud.topLeft,
        topRight: args.subtitle || hud.topRight,
        color: args.customColor || hud.color || '#ffffff',
      };
      defaultLabel = hud.label;
      defaultDur = hud.defaultDur || 4.0;
      if (args.y === undefined) args.y = hud.defaultY ?? 0;
    } else if (kind === 'callout') {
      const g = CALLOUT_GRAPHICS.find((c) => c.id.toLowerCase() === q || c.label.toLowerCase().includes(q)) || CALLOUT_GRAPHICS[0];
      elementData = { kind: 'callout', graphicId: g.id };
      defaultLabel = g.label;
      defaultDur = 4.0;
    } else if (kind === 'rawr_intro') {
      const tpl = ANIMATED_INTRO_TEMPLATES.find((t) => t.id.toLowerCase() === q || t.label.toLowerCase().includes(q)) || ANIMATED_INTRO_TEMPLATES[0];
      elementData = { kind: 'introRawr', templateId: tpl.id };
      defaultLabel = `${tpl.label} (.rawr)`;
      defaultDur = 2.8;
    } else {
      return { ok: false, error: `Unknown element kind: ${kind}` };
    }

    const track = args.track || 'overlay';
    ensureTrackExists(track);
    const clip = {
      id: uid('el'),
      label: args.label || defaultLabel,
      mediaType: 'image',
      track,
      start: +start.toFixed(3),
      duration: Number(args.duration ?? defaultDur),
      x: args.x ?? 0,
      y: args.y ?? 0,
      scale: 100,
      rotation: 0,
      opacity: 1,
      blendMode: 'source-over',
      filterPreset: 'none',
      effectPreset: 'none',
      animIn: 'popIn',
      animLoop: 'none',
      animOut: 'fadeOut',
      animInDur: 0.45,
      animOutDur: 0.45,
      fadeIn: 0,
      fadeOut: 0,
      transitionIn: { type: 'none', duration: 0.5 },
      elementData,
    };
    insertClipOnTimeline(clip);
    refreshUI();
    return { ok: true, kind, clipId: clip.id, label: clip.label, start: clip.start, duration: clip.duration };
  }

  async function adjustAudioMix(args = {}) {
    const state = bridge.getState();
    if (args.visualizerMode !== undefined) {
      state.stageVisualizerMode = args.visualizerMode;
    }

    const clip = resolveClip(
      bridge,
      args.clipId,
      (c) => c.mediaType === 'audio' || c.mediaType === 'video',
    );

    if (!clip) {
      if (args.visualizerMode !== undefined) {
        refreshUI();
        return { ok: true, stageVisualizerMode: state.stageVisualizerMode };
      }
      return { ok: false, error: 'No audio or video clip found to adjust.' };
    }

    if (args.volume !== undefined) clip.volume = clamp(Number(args.volume), 0, 2);
    if (args.muted !== undefined) clip.muted = Boolean(args.muted);
    if (args.fadeIn !== undefined) clip.fadeIn = clamp(Number(args.fadeIn), 0, clip.duration * 0.5);
    if (args.fadeOut !== undefined) clip.fadeOut = clamp(Number(args.fadeOut), 0, clip.duration * 0.5);

    const dspKeys = [
      ['gainDb', 'gain'],
      ['bassDb', 'bass'],
      ['trebleDb', 'treble'],
      ['pan', 'pan'],
      ['highPassHz', 'highPass'],
      ['lowPassHz', 'lowPass'],
      ['compressorPct', 'compressor'],
      ['aiNoiseReductionPct', 'aiNoiseReduction'],
      ['reverbPct', 'reverb'],
      ['eqMode', 'eqMode'],
    ];
    for (const [argKey, dspKey] of dspKeys) {
      if (args[argKey] !== undefined) {
        clip.audioDsp = clip.audioDsp || {};
        clip.audioDsp[dspKey] = args[argKey];
      }
    }

    if (args.matchVideoDuration) {
      const videoEnd = (state.project.clips || [])
        .filter((c) => c.mediaType === 'video' || c.track.startsWith('video'))
        .reduce((max, c) => Math.max(max, (c.start || 0) + (c.duration || 0)), 0);
      if (videoEnd > 0.2 && videoEnd > clip.start + 0.2) {
        clip.duration = +(videoEnd - clip.start).toFixed(3);
      }
    }

    let duckedCount = 0;
    if (args.duckOtherTracksDb !== undefined) {
      const duckDb = -Math.abs(Number(args.duckOtherTracksDb) || 6);
      for (const other of state.project.clips || []) {
        if (other.id === clip.id || other.muted) continue;
        if (other.mediaType !== 'audio' && other.mediaType !== 'video') continue;
        other.audioDsp = other.audioDsp || {};
        other.audioDsp.gain = clamp((other.audioDsp.gain ?? 0) + duckDb, -24, 24);
        duckedCount += 1;
      }
    }

    let silenceResult = null;
    if (args.removeSilences && clip.assetId) {
      const asset = (state.project.mediaLibrary || []).find((a) => a.id === clip.assetId);
      if (asset) {
        const decoded = await decodeAssetAudioBuffer(asset);
        const thresholdDb = Number(args.removeSilences.thresholdDb ?? -38);
        const minSilenceSec = clamp(Number(args.removeSilences.minSilenceSec ?? 0.45), 0.1, 10);
        const paddingSec = clamp(Number(args.removeSilences.paddingSec ?? 0.08), 0, 0.4);
        const analysis = analyzeAudioBuffer(decoded, clip, { silenceDbThreshold: thresholdDb, minSilenceSec });
        const ranges = analysis.silentRanges
          .map((r) => ({
            start: r.start + paddingSec,
            end: r.end - paddingSec,
          }))
          .filter((r) => r.end - r.start >= 0.15);

        if (ranges.length) {
          const owner = bridge.ownerOf?.(clip) || state.project.clips;
          const idx = owner.indexOf(clip);
          const speed = Math.max(0.25, clip.speed ?? 1);
          const origStart = clip.start;
          const origEnd = clip.start + clip.duration;
          const origTrim = clip.trimStart || 0;

          const keptSegments = [];
          let cursor = origStart;
          for (const r of ranges) {
            if (r.start > cursor + 0.1) {
              keptSegments.push({ start: cursor, end: Math.min(origEnd, r.start) });
            }
            cursor = Math.max(cursor, r.end);
          }
          if (origEnd > cursor + 0.1) {
            keptSegments.push({ start: cursor, end: origEnd });
          }

          if (keptSegments.length) {
            let rippleCursor = origStart;
            const newClips = [];
            for (let i = 0; i < keptSegments.length; i += 1) {
              const seg = keptSegments[i];
              const segDur = +(seg.end - seg.start).toFixed(3);
              const segClip = i === 0 ? clip : copyClip(clip, uid);
              segClip.start = +rippleCursor.toFixed(3);
              segClip.duration = segDur;
              segClip.trimStart = +(origTrim + (seg.start - origStart) * speed).toFixed(3);
              segClip.motionOffset = +((clip.motionOffset || 0) + (seg.start - origStart)).toFixed(3);
              newClips.push(segClip);
              rippleCursor += segDur;
            }
            owner.splice(idx, 1, ...newClips);
            const totalRemovedSec = +(origEnd - rippleCursor).toFixed(3);
            for (const peer of owner) {
              if (!newClips.includes(peer) && peer.track === clip.track && peer.start >= origEnd - 0.05) {
                peer.start = Math.max(0, +(peer.start - totalRemovedSec).toFixed(3));
              }
            }
            silenceResult = {
              removedRangesCount: ranges.length,
              keptSegmentsCount: newClips.length,
              totalRemovedSec,
            };
          }
        } else {
          silenceResult = { removedRangesCount: 0, totalRemovedSec: 0 };
        }
      }
    }

    refreshUI();
    return {
      ok: true,
      clipId: clip.id,
      volume: clip.volume ?? 1,
      muted: Boolean(clip.muted),
      audioDsp: clip.audioDsp || null,
      stageVisualizerMode: state.stageVisualizerMode || 'none',
      duckedCount,
      silenceResult,
    };
  }

  function playbackAndUiControl(args = {}) {
    const state = bridge.getState();
    const action = args.action;

    if (action === 'play') {
      bridge.setPlaying?.(true);
      return { ok: true, action, isPlaying: true };
    }
    if (action === 'pause') {
      bridge.setPlaying?.(false);
      return { ok: true, action, isPlaying: false };
    }
    if (action === 'seek') {
      const t = Math.max(0, Number(args.time ?? 0));
      if (typeof bridge.seekTo === 'function') bridge.seekTo(t, { autoScroll: true });
      else {
        state.currentTime = t;
        bridge.stageRenderer?.render?.(t, false, state.previewMuted);
      }
      return { ok: true, action, currentTime: state.currentTime };
    }
    if (action === 'set_bg_color') {
      state.project.backgroundColor = args.backgroundColor || '#090911';
      refreshUI();
      return { ok: true, action, backgroundColor: state.project.backgroundColor };
    }
    if (action === 'open_left_tab') {
      if (typeof bridge.openLeftTab === 'function') bridge.openLeftTab(args.tab || 'media');
      else {
        state.activeLeftTab = args.tab || 'media';
        refreshUI();
      }
      return { ok: true, action, activeLeftTab: state.activeLeftTab };
    }
    if (action === 'open_right_tab') {
      if (typeof bridge.openRightTab === 'function') bridge.openRightTab(args.tab || 'colors');
      else {
        state.activeRightTab = args.tab || 'colors';
        refreshUI();
      }
      return { ok: true, action, activeRightTab: state.activeRightTab };
    }
    if (action === 'recommend_export') {
      return { ok: true, action, ...analyzeTimelineExportReadiness({ targetHeight: args.targetHeight, fps: args.fps }) };
    }
    if (action === 'open_export') {
      const readiness = analyzeTimelineExportReadiness({ targetHeight: args.targetHeight, fps: args.fps });
      bridge.openExportModal?.();
      return { ok: true, action, opened: true, ...readiness };
    }
    if (action === 'undo') {
      const prev = bridge.history?.undo?.(snapshotProject().projectMeta);
      if (prev) restoreSnapshot({ projectMeta: prev });
      return { ok: true, action, applied: Boolean(prev) };
    }
    if (action === 'redo') {
      const next = bridge.history?.redo?.(snapshotProject().projectMeta);
      if (next) restoreSnapshot({ projectMeta: next });
      return { ok: true, action, applied: Boolean(next) };
    }

    return { ok: false, error: `Unknown playback_and_ui_control action: ${action}` };
  }

  async function executeTool(name, args = {}) {
    switch (name) {
      case 'inspect_timeline':
        return { ok: true, snapshot: buildEditorSnapshot(bridge) };
      case 'search_catalog': {
        const matches = searchCatalog({
          category: args.category || 'all',
          query: args.query || '',
          limit: args.limit || 25,
        });
        return { ok: true, count: matches.length, matches };
      }
      case 'sample_video_frames':
        return sampleVideoFrames(args);
      case 'analyze_audio_and_silence':
        return analyzeAudioAndSilence(args);
      case 'detect_scene_cuts_and_quality':
        return detectSceneCutsAndQuality(args);
      case 'edit_clip_timeline':
        return editClipTimeline(args);
      case 'organize_and_sync_timeline':
        return organizeAndSyncTimeline(args);
      case 'transform_and_crop_clip':
        return transformAndCropClip(args);
      case 'set_speed_and_animation':
        return setSpeedAndAnimation(args);
      case 'apply_visual_look':
        return applyVisualLook(args);
      case 'add_or_edit_text':
        return addOrEditText(args);
      case 'add_element_media_or_sfx':
        return addElementMediaOrSfx(args);
      case 'apply_viral_edit_style': {
        const state = bridge.getState();
        const target = resolveClip(bridge, args.clipId, (c) => c.mediaType !== 'audio' && !c.track.startsWith('text'));
        const res = applyViralStyleRecipe({
          project: state.project,
          targetClip: target,
          styleId: args.style,
          start: args.start,
          end: args.end,
          options: {
            bpm: args.bpm,
            titleText: args.titleText,
            subtitleText: args.subtitleText,
            watermark: args.watermark,
            eras: args.eras,
            accentColor: args.accentColor,
            addOverlays: args.addOverlays,
          },
          uidFn: uid,
          ensureTrackExists,
          ownerOf: bridge.ownerOf,
          startOf: bridge.startOf,
        });
        if (res.ok) refreshUI();
        return res;
      }
      case 'adjust_audio_mix':
        return adjustAudioMix(args);
      case 'playback_and_ui_control':
        return playbackAndUiControl(args);
      default:
        return { ok: false, error: `Unknown tool: ${name}` };
    }
  }

  return {
    snapshotProject,
    restoreSnapshot,
    computeChangeSummary,
    executeTool,
    analyzeTimelineExportReadiness,
  };
}
