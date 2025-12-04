
import React, { useState, useEffect } from 'react';
import { User, Reservation, DaySlot, DEFAULT_USERS, APP_TITLE_STORAGE_KEY, LOCAL_STORAGE_KEY, USERS_STORAGE_KEY } from './types';
import { UserSelector } from './components/UserSelector';
import { DayCard } from './components/DayCard';
import { LaundryBot } from './components/LaundryBot';
import { ConfirmModal } from './components/ConfirmModal';
import { PinModal } from './components/PinModal';
import { ChangePinModal } from './components/ChangePinModal';
import { DeveloperPanel } from './components/DeveloperPanel';

type ModalState = {
  isOpen: boolean;
  type: 'cancel_reservation' | 'reset_pin' | 'general_info' | 'delete_user';
  data?: string; // used for date in cancellation or userId in pin reset/delete
  title: string;
  message: string;
};

// Helper to get current date string (YYYY-MM-DD) in Singapore Time
const getSGTDateString = () => {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Singapore',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
};

const App: React.FC = () => {
  // Initialize users from LocalStorage or fallback to DEFAULT_USERS
  const [users, setUsers] = useState<User[]>(() => {
    const savedUsers = localStorage.getItem(USERS_STORAGE_KEY);
    if (savedUsers) {
      try {
        const parsedUsers = JSON.parse(savedUsers);
        // Data Migration: Ensure all users have a defaultPin property
        // If it's missing (legacy data), fill it from DEFAULT_USERS or fallback to '0000'
        return parsedUsers.map((u: any) => ({
          ...u,
          defaultPin: u.defaultPin || (DEFAULT_USERS.find(d => d.id === u.id)?.pin || '0000')
        }));
      } catch (e) {
        console.error("Failed to parse users", e);
      }
    }
    return DEFAULT_USERS;
  });

  // App Title State
  const [appTitle, setAppTitle] = useState(() => {
    return localStorage.getItem(APP_TITLE_STORAGE_KEY) || '79A Toa Payoh';
  });

  // Current User can be null (Guest)
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [days, setDays] = useState<DaySlot[]>([]);
  
  // Track the current date in Singapore. 
  // This acts as the anchor for the schedule.
  const [currentSGTDate, setCurrentSGTDate] = useState(getSGTDateString());
  
  // Confirm Modal State
  const [confirmModal, setConfirmModal] = useState<ModalState>({
    isOpen: false,
    type: 'cancel_reservation',
    title: '',
    message: ''
  });

  // PIN & Settings Modal State
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [changePinModalOpen, setChangePinModalOpen] = useState(false);
  const [pendingUser, setPendingUser] = useState<User | null>(null);

  // Sync users to LocalStorage whenever they change
  useEffect(() => {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
  }, [users]);

  // Sync App Title to LocalStorage
  useEffect(() => {
    localStorage.setItem(APP_TITLE_STORAGE_KEY, appTitle);
  }, [appTitle]);

  // Sync currentUser object with users state (in case name/pin updates)
  useEffect(() => {
    if (currentUser) {
      const updatedUser = users.find(u => u.id === currentUser.id);
      if (updatedUser) {
         if (updatedUser !== currentUser) setCurrentUser(updatedUser);
      } else {
         // User was deleted
         setCurrentUser(null);
      }
    }
  }, [users, currentUser]);

  // Load reservations
  useEffect(() => {
    const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (saved) {
      try {
        setReservations(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to parse reservations", e);
      }
    }
  }, []);

  // Save reservations
  useEffect(() => {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(reservations));
  }, [reservations]);

  // Auto-Refresh Logic: Check every minute if the date in Singapore has changed (Midnight trigger)
  useEffect(() => {
    const timer = setInterval(() => {
      const nowSGT = getSGTDateString();
      if (nowSGT !== currentSGTDate) {
        console.log("Midnight in Singapore! Updating schedule...", nowSGT);
        setCurrentSGTDate(nowSGT);
      }
    }, 60000); // Check every 60 seconds

    return () => clearInterval(timer);
  }, [currentSGTDate]);

  // Generate schedule based on currentSGTDate
  useEffect(() => {
    const nextDays: DaySlot[] = [];
    
    // Create a Date object from the SGT string.
    // We treat this string as local time for iteration logic to avoid timezone offset shifts.
    // e.g. "2023-12-09" -> Date(2023, 11, 09)
    const startObj = new Date(currentSGTDate + 'T00:00:00');
    
    const weekDaysZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

    for (let i = 0; i < 14; i++) {
      const d = new Date(startObj);
      d.setDate(startObj.getDate() + i);
      
      const year = d.getFullYear();
      const monthStr = String(d.getMonth() + 1).padStart(2, '0');
      const dayStr = String(d.getDate()).padStart(2, '0');
      const dateStr = `${year}-${monthStr}-${dayStr}`;
      
      let dayName = '';
      if (i === 0) {
        dayName = '今天 (Today)';
      } else if (i === 1) {
        dayName = '明天 (Tomorrow)';
      } else {
        const month = d.getMonth() + 1;
        const day = d.getDate();
        const weekDay = weekDaysZH[d.getDay()];
        dayName = `${month}月${day}日 · ${weekDay}`;
      }

      nextDays.push({
        date: dateStr,
        dayName: dayName,
        formattedDate: dateStr,
        reservation: reservations.find(r => r.date === dateStr)
      });
    }
    setDays(nextDays);
  }, [reservations, currentSGTDate]);

  const handleBook = (date: string) => {
    if (!currentUser) return;
    if (reservations.some(r => r.date === date)) return;

    const newReservation: Reservation = {
      date,
      userId: currentUser.id,
      timestamp: Date.now()
    };

    setReservations(prev => [...prev, newReservation]);
  };

  // Step 1: User Switch Logic
  const initiateUserSwitch = (newUser: User) => {
    if (currentUser && newUser.id === currentUser.id) return;
    setPendingUser(newUser);
    setPinModalOpen(true);
  };

  const handlePinSuccess = () => {
    if (pendingUser) {
      setCurrentUser(pendingUser);
    }
    setPinModalOpen(false);
    setPendingUser(null);
  };

  // Step 2: Update Profile Logic (Name & PIN)
  const handleUpdateProfile = (newName: string, newPin?: string) => {
    if (!currentUser) return;
    
    setUsers(prevUsers => prevUsers.map(user => 
      user.id === currentUser.id 
        ? { 
            ...user, 
            name: newName,
            pin: newPin || user.pin // if newPin is provided (not empty), update it, else keep old
          } 
        : user
    ));
    setChangePinModalOpen(false);
    alert('账号设置已更新！(Profile Updated Successfully)');
  };

  // Step 3: Update App Title (Developer Panel)
  const handleTitleUpdate = (newTitle: string) => {
    setAppTitle(newTitle);
    setConfirmModal({
      isOpen: true,
      type: 'general_info',
      title: '设置已保存',
      message: '应用标题已成功更新！\n(Title Updated Successfully)'
    });
  };
  
  // Step 3.5: Add New User (Developer Panel)
  const handleAddUser = (name: string, id: string) => {
    if (users.some(u => u.id === id)) {
      alert('Error: User ID already exists.');
      return;
    }
    
    const colors = ['text-emerald-600', 'text-cyan-600', 'text-amber-600', 'text-fuchsia-600', 'text-lime-600', 'text-teal-600', 'text-rose-600'];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];

    // Dynamic PIN Generation Logic
    // If it's the 4th user, PIN is 4444. 
    // Logic: (Total Users + 1) % 10 -> repeat 4 times.
    const order = users.length + 1;
    const digit = order % 10;
    const generatedPin = String(digit).repeat(4);

    const newUser: User = {
      id,
      name,
      color: randomColor,
      pin: generatedPin,
      defaultPin: generatedPin
    };

    setUsers(prev => [...prev, newUser]);
    setConfirmModal({
      isOpen: true,
      type: 'general_info',
      title: '用户创建成功',
      message: `新用户 "${name}" 已添加。\n它是第 ${order} 位成员，默认 PIN 为: ${generatedPin}`
    });
  };

  // Step 3.6 Delete User
  const handleDeleteUser = (userId: string) => {
    const userToDelete = users.find(u => u.id === userId);
    if (!userToDelete) return;

    setConfirmModal({
      isOpen: true,
      type: 'delete_user',
      data: userId,
      title: '删除用户',
      message: `⚠️ 确定要删除用户 "${userToDelete.name}" 吗？\n删除后，该用户的所有预定记录也会被清除。`
    });
  }

  // Step 4: Reset PIN Logic (Developer Panel)
  const handleResetPin = (userId: string) => {
    const userInfo = users.find(u => u.id === userId);
    if (!userInfo) return;

    setConfirmModal({
      isOpen: true,
      type: 'reset_pin',
      data: userId,
      title: '重置密码',
      message: `确定要将 ${userInfo.name} 的密码重置为默认值 (${userInfo.defaultPin}) 吗？`
    });
  };

  // Step 5: Cancel Logic
  const initiateCancel = (date: string) => {
    if (!currentUser) return;

    const reservation = reservations.find(r => r.date === date);
    
    if (!reservation) {
      setReservations(prev => [...prev]); 
      return;
    }

    if (reservation.userId !== currentUser.id) {
      alert("⚠️ 你不能取消别人的预定！\n(You cannot cancel someone else's booking)");
      return;
    }

    setConfirmModal({
      isOpen: true,
      type: 'cancel_reservation',
      data: date,
      title: '取消预定',
      message: '确定要放弃这一天的洗衣时间吗？\n取消后其他人可以立即抢占。'
    });
  };

  const handleLogout = () => {
    setCurrentUser(null);
  };

  const handleConfirmAction = () => {
    if (confirmModal.type === 'cancel_reservation' && confirmModal.data) {
      setReservations(prev => prev.filter(r => r.date !== confirmModal.data));
    } else if (confirmModal.type === 'reset_pin' && confirmModal.data) {
       const userId = confirmModal.data;
       const user = users.find(u => u.id === userId);
       if (user) {
         setUsers(prevUsers => prevUsers.map(u => 
            u.id === userId ? { ...u, pin: u.defaultPin } : u
         ));
       }
    } else if (confirmModal.type === 'delete_user' && confirmModal.data) {
       const userId = confirmModal.data;
       // Remove user
       setUsers(prev => prev.filter(u => u.id !== userId));
       // Clean up reservations
       setReservations(prev => prev.filter(r => r.userId !== userId));
       // If current user is the deleted one, logout
       if (currentUser?.id === userId) {
         setCurrentUser(null);
       }
    }
    
    // Close modal
    setConfirmModal(prev => ({ ...prev, isOpen: false }));
  };

  const getConfirmButtonText = () => {
    switch (confirmModal.type) {
      case 'cancel_reservation': return '确认取消';
      case 'reset_pin': return '确认重置';
      case 'delete_user': return '确认删除';
      default: return '确定';
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-20 font-sans">
      
      {/* Sky Blue Gradient Header Area */}
      <div className="bg-gradient-to-r from-sky-400 to-blue-500 pb-8 pt-6 px-4 shadow-lg rounded-b-[2rem]">
        <div className="max-w-xl mx-auto">
          {/* Top Bar */}
          <div className="flex justify-between items-center mb-6 text-white h-10">
            <div className="flex items-center gap-2">
              <div className="bg-white/20 p-1 rounded-lg backdrop-blur-sm">
                {/* Washing Machine Icon */}
                <svg className="w-9 h-9" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 3H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V5a2 2 0 00-2-2z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 18a5 5 0 100-10 5 5 0 000 10z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7h8" />
                </svg>
              </div>
              <h1 className="text-xl font-bold tracking-wide truncate max-w-[200px]">{appTitle}</h1>
            </div>
            
            {/* Action Buttons - Only Visible when Logged In */}
            {currentUser && (
              <div className="flex gap-2 animate-[fadeIn_0.3s_ease-out]">
                 {/* Settings Button */}
                 <button 
                   onClick={() => setChangePinModalOpen(true)}
                   className="p-2 bg-white/10 rounded-full hover:bg-white/20 transition flex items-center justify-center w-8 h-8"
                   title="账号设置 (Account Settings)"
                 >
                   <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                 </button>

                 {/* Logout Button */}
                 <button 
                   onClick={handleLogout}
                   className="p-2 bg-white/10 rounded-full hover:bg-white/20 transition flex items-center gap-1 text-xs px-3"
                 >
                   <span>退出</span>
                   <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
                 </button>
              </div>
            )}
          </div>

          {/* User Selector */}
          <UserSelector currentUser={currentUser} users={users} onUserChange={initiateUserSwitch} />
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-xl mx-auto px-4 -mt-4">
        
        {/* Schedule Header */}
        <div className="flex items-center gap-2 mb-4 mt-8 px-1">
          <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
          <h2 className="text-gray-500 font-medium text-sm">未来两周排期</h2>
        </div>

        {/* List of Days */}
        <div className="space-y-3">
          {days.map(slot => (
            <DayCard
              key={slot.date}
              slot={slot}
              currentUser={currentUser}
              users={users}
              onBook={handleBook}
              onCancel={initiateCancel}
            />
          ))}
        </div>
      </main>

      {/* Developer Panel */}
      <DeveloperPanel 
        users={users} 
        onResetPin={handleResetPin} 
        onDeleteUser={handleDeleteUser}
        appTitle={appTitle}
        onTitleChange={handleTitleUpdate}
        onAddUser={handleAddUser}
      />

      <LaundryBot />

      {/* Modals */}
      <ConfirmModal 
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
        isDestructive={confirmModal.type === 'delete_user'} // Delete is destructive
        confirmText={getConfirmButtonText()}
        showCancel={confirmModal.type !== 'general_info'}
      />

      <PinModal
        isOpen={pinModalOpen}
        targetUser={pendingUser}
        onSuccess={handlePinSuccess}
        onCancel={() => {
          setPinModalOpen(false);
          setPendingUser(null);
        }}
      />

      {currentUser && (
        <ChangePinModal 
          isOpen={changePinModalOpen}
          currentUser={currentUser}
          onSave={handleUpdateProfile}
          onCancel={() => setChangePinModalOpen(false)}
        />
      )}
    </div>
  );
};

export default App;
