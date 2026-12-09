import React from "react";
import { Composition } from "remotion";
import { FootballEpisode, EpisodeProps } from "./FootballEpisode";

const sampleProps: EpisodeProps = {
  alenaImgUrl: "https://raw.githubusercontent.com/YOUR_USER/alena-rania-football-3d/main/assets/characters/alena_master.png",
  raniaImgUrl: "https://raw.githubusercontent.com/YOUR_USER/alena-rania-football-3d/main/assets/characters/rania_master.png",
  scenes: [
    {
      scene_id: "EP_001_SC_01",
      durationSec: 10,
      activeChars: ["CHAR_ALENA", "CHAR_RANIA"],
      cameraShot: "Medium Two-Shot",
      overlayText: "Update Seru Liga Champions & Arsenal",
      voText: "Halo teman-teman! Balik lagi bareng Alena dan Rania!"
    }
  ]
};

export const RemotionRoot: React.FC = () => {
  const totalFrames = sampleProps.scenes.reduce(
    (sum, s) => sum + Math.max(30, Math.round((s.durationSec || 10) * 30)),
    0
  );

  return (
    <Composition
      id="FootballEpisode"
      component={FootballEpisode}
      durationInFrames={Math.max(300, totalFrames)}
      fps={30}
      width={1280}
      height={720}
      defaultProps={sampleProps}
    />
  );
};
