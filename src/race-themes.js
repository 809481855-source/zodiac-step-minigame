'use strict';

// 赛道配色主题：按 track 序号取一套色板，绘制逻辑在 race-track.js。
const THEMES=[
  {name:'晨露草原',
   sky:['#c3dddc','#d8e6b1','#a9c27f','#8ca970'],verge:['#a6bb7d','#7f9f65','#789b65','#a2b880'],track:['#acc588','#9fb980','#b2c88d'],plant:['#587e5695','#6c965d','#dbe0a3'],bands:['#8dc351','#72ac38'],
   fence:{rail:'#e2d3a1',post:'#638453',mark:'#fff0c8',width:2.2,postWidth:4.65,postGap:1},
   hurdle:{tint:'#ba7758',stripe:'#fff0c8',leg:'#566345'},
   log:'log',hoop:['#e0655a','#e8b64f','#5aa6c8'],hoopStand:'#b98d63',
   platform:{face:'#93b96e',top:'#bcd695',edge:'#eaf2c8',post:'#8b7a5a'}},
  {name:'苔石小径',
   sky:['#cbdcd2','#d6e2bd','#a2b789','#8a9c74'],verge:['#a4b18b','#7d8f6c','#748768','#9fae8a'],track:['#a8b98c','#9aab80','#b0c192'],plant:['#5a6f5895','#86a07a','#cfd8bb'],bands:['#93bd5c','#7aa844'],
   fence:{rail:'#cfd6c6',post:'#8c978a',mark:'#eef1e6',width:5.2,postWidth:5.2,postGap:1},
   hurdle:{tint:'#9aa79a',stripe:'#e7ede0',leg:'#6f7d70'},
   log:'moss',hoop:['#6f8f5e','#7f9d69','#8fae74'],hoopStand:'#8d8f82',
   platform:{face:'#8d9b84',top:'#b2bea4',edge:'#e4e9d8',post:'#7c8778'}},
  {name:'竹林赛道',
   sky:['#cbe4cf','#d9e9ae','#a6c47c','#8fae69'],verge:['#a6c184','#7fa562','#779f5d','#a4be84'],track:['#b0ca86','#a2bd7a','#bad090'],plant:['#4f7b4c95','#79a55f','#dce9ad'],bands:['#8fc64d','#74ae33'],
   fence:{rail:'#d9cd93',post:'#89a35c',mark:'#f2ead0',width:2.4,postWidth:4.2,postGap:2},
   hurdle:{tint:'#c8bd86',stripe:'#f0e8c6',leg:'#7d9a58'},
   log:'bamboo',hoop:['#8aa85c','#9db86b','#7d9a54'],hoopStand:'#a89263',
   platform:{face:'#8ba35f',top:'#b9ce8b',edge:'#e8f0c6',post:'#a3906a'}},
  {name:'溪谷青青',
   sky:['#c9e6d8','#dcf0c2','#a9d193','#8fbf7c'],verge:['#a7c996','#82b072','#7aa96c','#a7c796'],track:['#b7d292','#a9c986','#c0d99c'],plant:['#4f7f6495','#7cb473','#e3f0bf'],bands:['#95c855','#7aae3a'],
   fence:{rail:'#f0e4c8',post:'#8a6f4f',mark:'#dcc7a4',width:2.1,postWidth:4.4,postGap:3},
   hurdle:{tint:'#a8895f',stripe:'#f4ead2',leg:'#6f8a5c'},
   log:'pool',hoop:['#5f9f6a','#74b07a','#8cc287'],hoopStand:'#9a8a6b',
   platform:{face:'#94b26b',top:'#bfd794',edge:'#eef6cc',post:'#8d7a58'}},
  {name:'果岭草坪',
   sky:['#c8dedd','#dceaea','#b6cf9f','#95b47f'],verge:['#a8bd88','#86a06c','#7d9a63','#a3b98a'],track:['#b6cc8c','#a9c180','#bfd495'],plant:['#587e5695','#6c965d','#e8f0c2'],bands:['#8cc24a','#71a932'],
   fence:{rail:'#fbfaf0',post:'#e6e3d4',mark:'#cfd2c4',width:4.6,postWidth:5.2,postGap:2},
   hurdle:{tint:'#f2efe2',stripe:'#d9614e',leg:'#c9c6b6'},
   log:'hay',hoop:['#e0655a','#e8b64f','#5aa6c8'],hoopStand:'#cfcbbc',
   platform:{face:'#93b96e',top:'#c3daa0',edge:'#f4f8e2',post:'#dcd9c8'}}
];
const themeFor=track=>THEMES[Number.isInteger(track)&&track>=0&&track<THEMES.length?track:0];

module.exports = { THEMES, themeFor };
