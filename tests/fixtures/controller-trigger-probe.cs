using System;
using System.Collections.Generic;
namespace GalacticConquest {
  static class TriggerProbe {
    static void Assert(bool ok,string message){if(!ok)throw new Exception(message);}
    static void Main(){
      foreach(bool left in new[]{true,false}){
        Assert(!ControllerHost.TriggerDown(32767,left,false),"neutral trigger");
        Assert(!ControllerHost.TriggerDown(left?42000:23535,left,false),"below press threshold");
        Assert(ControllerHost.TriggerDown(left?51000:14535,left,false),"trigger press");
        Assert(ControllerHost.TriggerDown(left?42000:23535,left,true),"held trigger hysteresis");
        Assert(!ControllerHost.TriggerDown(left?38000:27535,left,true),"released trigger");
        Assert(!ControllerHost.TriggerDown(left?0:65535,left,false),"opposite trigger");
      }
      var slots=new System.Collections.Generic.Dictionary<int,uint>{{0,0x028e045e},{1,0x02ea045e}};
      Assert(ControllerHost.MatchSlot(0x028e045e,new uint[]{0x028e045e,0x02ea045e},slots)==0,"unique virtual controller slot");
      Assert(ControllerHost.MatchSlot(0x02ea045e,new uint[]{0x028e045e,0x02ea045e},slots)==1,"unique native controller slot");
      Assert(ControllerHost.MatchSlot(0x028e045e,new uint[]{0x028e045e,0x028e045e},slots)==-1,"identical controllers must not be guessed");
      slots[2]=0x028e045e;Assert(ControllerHost.MatchSlot(0x028e045e,new uint[]{0x028e045e},slots)==-1,"duplicate XInput identities must not be guessed");
      var pressedSlots=new System.Collections.Generic.Dictionary<int,uint>{{0,4096},{1,0}};
      Assert(ControllerHost.MatchPressedSlot(4096,new uint[]{4096,0},pressedSlots)==0,"one captain button identifies its actual API slot");
      pressedSlots[1]=4096;Assert(ControllerHost.MatchPressedSlot(4096,new uint[]{4096,4096},pressedSlots)==-1,"simultaneous equal buttons are ambiguous");
      Assert(ControllerHost.MatchPressedSlot(0,new uint[]{0,0},pressedSlots)==-1,"idle devices are never guessed");
      var a=Guid.NewGuid();var b=Guid.NewGuid();var identity=new ControllerHost.SlotBindings();
      var products=new Dictionary<Guid,uint>{{a,0x028e045e},{b,0x028e045e}};
      var buttons=new Dictionary<Guid,uint>{{a,4096},{b,0}};
      var connected=new Dictionary<int,uint>{{0,0x028e045e},{1,0x028e045e}};
      pressedSlots[0]=4096;pressedSlots[1]=0;
      Assert(identity.Update(products,buttons,connected,pressedSlots)[a]==-1,"one sample is not enough to pair identical pads");
      Assert(identity.Update(products,buttons,connected,pressedSlots)[a]==0,"setup input learns first real XInput index");
      buttons[a]=0;buttons[b]=4096;pressedSlots[0]=0;pressedSlots[1]=4096;
      identity.Update(products,buttons,connected,pressedSlots);
      Assert(identity.Update(products,buttons,connected,pressedSlots)[b]==1,"next setup input learns second real XInput index");
      buttons[b]=0;pressedSlots[1]=0;
      for(int i=0;i<20000;i++){
        var retained=identity.Update(products,buttons,connected,pressedSlots);
        Assert(retained[a]==0&&retained[b]==1,"idle turns must not expire the initial controller assignment");
      }
      connected.Remove(1);pressedSlots.Remove(1);
      var changed=identity.Update(products,buttons,connected,pressedSlots);
      Assert(changed[a]==-1&&changed[b]==-1,"a disconnect invalidates ambiguous identities instead of swapping players");
      connected[1]=0x028e045e;pressedSlots[1]=4096;pressedSlots[0]=4096;buttons[a]=4096;buttons[b]=4096;
      identity.Update(products,buttons,connected,pressedSlots);changed=identity.Update(products,buttons,connected,pressedSlots);
      Assert(changed[a]==-1&&changed[b]==-1,"simultaneous matching input never invents an assignment");
      pressedSlots[0]=0;buttons[a]=0;identity.Update(products,buttons,connected,pressedSlots);
      Assert(identity.Update(products,buttons,connected,pressedSlots)[b]==1,"normal input re-identifies a reconnected pad");
      Console.WriteLine("Native trigger thresholds and hysteresis passed.");
    }
  }
}
