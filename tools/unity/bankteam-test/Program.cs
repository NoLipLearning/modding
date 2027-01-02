using System;
using PaidLeave.Sim;

void Check(bool ok) { if (!ok) throw new Exception("Bank crew choice failed"); }
foreach (bool leader in new[]{true,false})
{
    Check(BankChoice.Select(leader,-1,-1)==-1);
    Check(BankChoice.Select(leader,0,-1)==0);
    Check(BankChoice.Select(leader,-1,1)==1);
    Check(BankChoice.Select(leader,1,0)==(leader ? 1 : 0));
}
Check(BankChoice.Front(1,9) && BankChoice.Front(4,4) && !BankChoice.Front(9,1));
Check(BankChoice.Fighting("armed",true,1,false));
Check(!BankChoice.Fighting("armed",true,0,false));
Check(!BankChoice.Fighting("armed",true,1,true));
Check(!BankChoice.Fighting("armed",false,1,false));
Check(!BankChoice.Fighting("hands_up",true,1,false));
Console.WriteLine("Bank sector, contact selection and readiness checks passed");
