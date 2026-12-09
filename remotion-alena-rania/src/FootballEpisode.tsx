import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  interpolate,
  Sequence,
  spring,
  useCurrentFrame,
  useVideoConfig
} from "remotion";

export interface SceneItem {
  scene_id: string;
  durationSec: number;
  activeChars: string[];
  cameraShot: string;
  overlayText: string;
  voText: string;
  voAudioUrl?: string;
}

export interface EpisodeProps {
  scenes: SceneItem[];
  alenaImgUrl: string;
  raniaImgUrl: string;
}

const SceneLayer: React.FC<{
  scene: SceneItem;
  alenaImgUrl: string;
  raniaImgUrl: string;
}> = ({ scene, alenaImgUrl, raniaImgUrl }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const entrance = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 110 }
  });

  const zoom = interpolate(frame, [0, durationInFrames], [1.0, 1.08], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp"
  });

  const alenaBob = Math.sin(frame * 0.14) * 8;
  const raniaBob = Math.sin(frame * 0.18 + 1.2) * 10;

  return (
    <AbsoluteFill
      style={{
        background: "linear-gradient(135deg, #0b132b 0%, #1c2541 55%, #3a0ca3 100%)",
        fontFamily: "system-ui, sans-serif",
        color: "#fff",
        padding: 40
      }}
    >
      {scene.voAudioUrl ? <Audio src={scene.voAudioUrl} /> : null}

      {/* Header / Overlay Bola */}
      <div
        style={{
          transform: `translateY(${interpolate(entrance, [0, 1], [-30, 0])}px)`,
          background: "rgba(15, 23, 42, 0.88)",
          border: "2px solid #ef4444",
          borderRadius: 16,
          padding: "16px 24px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center"
        }}
      >
        <div style={{ fontSize: 26, fontWeight: 700 }}>⚽ {scene.overlayText}</div>
        <div style={{ fontSize: 18, color: "#94a3b8" }}>{scene.scene_id}</div>
      </div>

      {/* Karakter Alena & Rania */}
      <div
        style={{
          flex: 1,
          display: "flex",
          justifyContent: "space-around",
          alignItems: "center",
          transform: `scale(${zoom})`
        }}
      >
        {scene.activeChars.includes("CHAR_ALENA") && (
          <div style={{ transform: `translateY(${alenaBob}px)`, textAlign: "center" }}>
            <Img
              src={alenaImgUrl}
              style={{
                width: 340,
                height: 400,
                objectFit: "cover",
                borderRadius: 24,
                border: "3px solid rgba(255,255,255,0.2)"
              }}
            />
            <div style={{ marginTop: 10, fontWeight: 700, fontSize: 22 }}>ALENA</div>
          </div>
        )}

        {scene.activeChars.includes("CHAR_RANIA") && (
          <div style={{ transform: `translateY(${raniaBob}px)`, textAlign: "center" }}>
            <Img
              src={raniaImgUrl}
              style={{
                width: 300,
                height: 350,
                objectFit: "cover",
                borderRadius: 24,
                border: "3px solid rgba(255,255,255,0.2)"
              }}
            />
            <div style={{ marginTop: 10, fontWeight: 700, fontSize: 22 }}>RANIA</div>
          </div>
        )}
      </div>

      {/* Subtitle / Naskah VO */}
      <div
        style={{
          background: "rgba(2, 6, 23, 0.92)",
          border: "1px solid #334155",
          borderRadius: 16,
          padding: "18px 24px",
          fontSize: 25,
          lineHeight: 1.4
        }}
      >
        {scene.voText}
      </div>
    </AbsoluteFill>
  );
};

export const FootballEpisode: React.FC<EpisodeProps> = ({
  scenes,
  alenaImgUrl,
  raniaImgUrl
}) => {
  const { fps } = useVideoConfig();
  let currentFrame = 0;

  return (
    <AbsoluteFill>
      {scenes.map((sc) => {
        const durFrames = Math.max(30, Math.round((sc.durationSec || 10) * fps));
        const fromFrame = currentFrame;
        currentFrame += durFrames;

        return (
          <Sequence key={sc.scene_id} from={fromFrame} durationInFrames={durFrames}>
            <SceneLayer
              scene={sc}
              alenaImgUrl={alenaImgUrl}
              raniaImgUrl={raniaImgUrl}
            />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
        
