(function (root) {
  'use strict';
  const steps = [
    '这只小白兔是你的第一只牧场动物。',
    '点右下角的兔印，打开牧场手账。',
    '点陶碟喂胡萝卜，也可以在商店选饲料，再按住草地投喂。',
    '按住动物左右拖动。鼠标划过掉落的金币就能收取。',
    '右键点动物，可以查看它的年龄、饱腹和健康。',
    '动物成年后会攒钱。轻点它，就能取出存币。',
    '用金币去商店买幼崽。星级越高，攒钱越快。'
  ];
  function mount(state, save) {
    const pane=document.getElementById('tutorial');
    const text=document.getElementById('tutorial-text');
    const next=document.getElementById('tutorial-next');
    function render(){
      pane.hidden=state.tutorialStep>=steps.length;
      if(pane.hidden)return;
      text.textContent=steps[state.tutorialStep];
      next.textContent=state.tutorialStep===steps.length-1?'完成':'继续';
    }
    function goTo(index){
      state.tutorialStep=index;
      render();save();
    }
    next.onclick=()=>goTo(state.tutorialStep+1);
    document.getElementById('tutorial-skip').onclick=()=>goTo(steps.length);
    pane.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.stopPropagation();goTo(steps.length);}
    });
    render();
  }
  root.PastureTutorial={mount};
})(globalThis);
